/**
 * /api/home: the only door the home Jarvis on JasMehr's laptop (EyeToy and Buzz/smartcam/ascend_link.py)
 * has into Firestore. Same scheme as bridge-routes.ts: the laptop holds no Admin SDK key, only a long
 * random key whose SHA-256 lives here (HOME_KEY_SHA256 wins). Everything is under ONE user's tree.
 *
 * The Home page in Ascend (signed in, owner only) writes commands to users/{uid}/homeCmds and a
 * "someone is looking" stamp to users/{uid}/homeLink/presence. The laptop calls POST /sync:
 * it sends its state (and the CCTV picture while CCTV is on), gets the waiting commands back
 * (they are deleted as they are handed over) and learns whether to sync fast (page open) or slowly.
 * The page reads users/{uid}/homeState/now, which only this server writes.
 */
import { Router, type Request, type Response } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { getAdminDb } from './admin-db';

export const homeRouter = Router();

const KEY_SHA256 = (process.env.HOME_KEY_SHA256 || 'b659ad982c436d4df1dcd171dd4f731fe8dfaa94cf75e141f68cf7bb102c5a5c').trim().toLowerCase();
const UID = (process.env.HOME_UID || 'dBZTvCHfyiPHFLjHxv2ckf37iOr2').trim();
const MAX_FEED = 200_000;              // a CCTV picture as a data URL; Firestore documents stop at 1 MB
const KEEP_STATE_MS = 60_000;          // with nobody looking, state is still saved once a minute

function keyOk(key: unknown): boolean {
  if (typeof key !== 'string' || key.length < 32 || key.length > 200) return false;
  const given = createHash('sha256').update(key).digest();
  const want = Buffer.from(KEY_SHA256, 'hex');
  return want.length === given.length && timingSafeEqual(given, want);
}

homeRouter.use((req: Request, res: Response, next) => {
  if (!keyOk(req.headers['x-home-key'])) {
    res.status(401).json({ error: 'Wrong or missing home key.' });
    return;
  }
  next();
});

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Only the fields the page shows, each capped, so the laptop cannot write anything else. */
function cleanState(raw: unknown) {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const mics = Array.isArray(s.mics) ? s.mics.slice(0, 8).map((m) => {
    const o = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
    const level = Number(o.level);
    return { name: str(o.name, 60), on: o.on === true, level: Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0 };
  }) : [];
  return { state: str(s.state, 20), text: str(s.text, 400), cctv: s.cctv === true, lightFx: s.lightFx !== false,
    cams: ['both', 'eyetoy', 'laptop'].includes(String(s.cams)) ? String(s.cams) : 'both', caption: str(s.caption, 120), mics,
    phoneLink: /^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/\?k=[A-Za-z0-9_-]{8,64}$/.test(String(s.phoneLink)) ? String(s.phoneLink) : '' };
}

let lastSaved = 0;

homeRouter.post('/sync', async (req: Request, res: Response) => {
  const d = await getAdminDb();
  if (!d) { res.status(503).json({ error: 'Firestore is not configured on the server.' }); return; }
  const body = (req.body ?? {}) as { state?: unknown; feed?: unknown };
  try {
    const presence = (await d.doc(`users/${UID}/homeLink/presence`).get()).data() ?? {};
    const viewing = Number(presence.until) > Date.now();
    const snap = await d.collection(`users/${UID}/homeCmds`).get();
    const docs = [...snap.docs].sort((a, b) => Number(a.data().at) - Number(b.data().at)).slice(0, 10);
    const cmds = docs.map((doc) => {
      const c = doc.data();
      return c.kind === 'mic'
        ? { kind: 'mic', name: str(c.name, 60), on: c.on === true }
        : { kind: 'ask', text: str(c.text, 200) };
    }).filter((c) => c.kind === 'mic' ? c.name : c.text);
    await Promise.all(docs.map((doc) => d.doc(`users/${UID}/homeCmds/${doc.id}`).delete()));
    if (viewing || cmds.length || Date.now() - lastSaved > KEEP_STATE_MS) {
      const feed = viewing && typeof body.feed === 'string' && body.feed.startsWith('data:image/jpeg;base64,')
        && body.feed.length <= MAX_FEED ? body.feed : '';
      await d.doc(`users/${UID}/homeState/now`).set({ ...cleanState(body.state), feed, updatedAt: Date.now() });
      lastSaved = Date.now();
    }
    res.json({ cmds, viewing });
  } catch (e) {
    res.status(500).json({ error: `Sync failed: ${(e as Error).message}` });
  }
});
