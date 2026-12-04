import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, getDocFromServer, onSnapshot, setDoc, type DocumentData, type DocumentReference } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { OSState } from '../types';

export const INITIAL_STATE: OSState = {
  lastVisit: todayStr(),
  water: 0,
  rituals: {},
  tasks: [],
  ideas: [],
  visionBoard: [],
  points: 0,
  wishes: 0,
};

function todayStr(): string {
  return new Date().toISOString().split('T')[0];
}

/** The exact subset of state persisted to Firestore, in a stable order. */
function syncPayload(s: OSState) {
  return {
    // users/{uid}
    tasks: s.tasks,
    ideas: s.ideas,
    visionBoard: s.visionBoard,
    points: s.points ?? 0,
    wishes: s.wishes ?? 0,
    showWishes: s.showWishes ?? true,
    features: s.features ?? null,
    jarvisPrefs: s.jarvisPrefs ?? null,
    finance: s.finance ?? null,
    journal: s.journal ?? null,
    // Everything below was in OSState but absent from this payload, so it
    // never reached Firestore and only survived via the localStorage cache —
    // meaning it silently reset on any second device or cleared browser.
    // `?? null` rather than leaving undefined: Firestore rejects undefined
    // values outright, and null reads back as "absent" in the merge below.
    setupComplete: s.setupComplete ?? false,
    displayName: s.displayName ?? null,
    atmosphereMode: s.atmosphereMode ?? null,
    customBackgrounds: s.customBackgrounds ?? null,
    glassOpacity: s.glassOpacity ?? null,
    glassBlur: s.glassBlur ?? null,
    navOrder: s.navOrder ?? null,
    navHidden: s.navHidden ?? null,
    // users/{uid}/dailyStates/{today}
    water: s.water,
    rituals: s.rituals,
    weight: s.weight ?? null,
    streak: s.streak ?? 0,
    streakDate: s.streakDate ?? null,
    primaryObjective: s.primaryObjective ?? null,
  };
}

const serialize = (s: OSState) => JSON.stringify(syncPayload(s));

/** Award points for newly-completed items (never for un-completing). */
function accruePoints(prev: OSState, next: OSState): number {
  let gained = 0;
  if (next.water > prev.water) gained += next.water - prev.water;

  const doneDelta = (a: Record<string, boolean>, b: Record<string, boolean>) =>
    Object.values(b).filter(Boolean).length - Object.values(a).filter(Boolean).length;
  gained += Math.max(0, doneDelta(prev.rituals, next.rituals));

  const tasksDelta = next.tasks.filter((t) => t.done).length - prev.tasks.filter((t) => t.done).length;
  gained += Math.max(0, tasksDelta);

  if (next.primaryObjective?.done && !prev.primaryObjective?.done) gained += 2;
  return gained;
}

export interface CloudSync {
  state: OSState | null;
  updateState: (updater: (prev: OSState) => OSState) => void;
}

/**
 * Owns the app's daily state and keeps it in sync with Firestore in real time.
 *
 * - Seeds instantly from a per-user localStorage cache (offline-first).
 * - Subscribes to `users/{uid}` and `users/{uid}/dailyStates/{today}` via
 *   onSnapshot so edits on one device appear on others.
 * - Debounced writes back to Firestore; an echo-guard (`lastSyncedRef`) prevents
 *   the snapshot→write→snapshot feedback loop.
 * - Nothing is written until both docs have arrived fresh from the server
 *   (`hydratedRef`). The cache can be days old on a phone that has not opened
 *   Ascend in a while, and writing it before the server copy landed put old
 *   values back over newer ones (on 1 Dec it switched five pages he had turned
 *   off back on). Changes made before that point stay local and are replaced
 *   by the server copy when it arrives.
 */
export function useCloudSync(uid: string | null): CloudSync {
  const [state, setState] = useState<OSState | null>(null);
  const lastSyncedRef = useRef<string>('');
  const hydratedRef = useRef(false);
  const freshRef = useRef({ user: false, daily: false });

  // Seed from cache + subscribe to remote docs whenever the user changes.
  useEffect(() => {
    const cacheKey = uid ? `ascend_state_${uid}` : 'ascend_state_guest';

    let seed: OSState = INITIAL_STATE;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) seed = { ...INITIAL_STATE, ...JSON.parse(cached) };
    } catch {
      /* ignore corrupt cache */
    }
    setState({ ...seed, lastVisit: todayStr() });
    lastSyncedRef.current = '';
    hydratedRef.current = false;
    freshRef.current = { user: false, daily: false };

    if (!uid) return;

    const userRef = doc(db, 'users', uid);
    const dailyRef = doc(db, 'users', uid, 'dailyStates', todayStr());

    let latestUser: DocumentData = {};
    let latestDaily: DocumentData = {};

    const mergeRemote = () => {
      setState((prev) => {
        const base = prev ?? INITIAL_STATE;
        const merged: OSState = {
          ...base,
          tasks: latestUser.tasks ?? base.tasks,
          ideas: latestUser.ideas ?? base.ideas,
          visionBoard: latestUser.visionBoard ?? base.visionBoard,
          points: latestUser.points ?? base.points,
          wishes: latestUser.wishes ?? base.wishes,
          showWishes: latestUser.showWishes ?? base.showWishes,
          features: latestUser.features ?? base.features,
          jarvisPrefs: latestUser.jarvisPrefs ?? base.jarvisPrefs,
          finance: latestUser.finance ?? base.finance,
          journal: latestUser.journal ?? base.journal,
          // null (written for "unset") falls through to the local value, so a
          // fresh account never clobbers settings already made on this device.
          setupComplete: latestUser.setupComplete ?? base.setupComplete,
          displayName: latestUser.displayName ?? base.displayName,
          atmosphereMode: latestUser.atmosphereMode ?? base.atmosphereMode,
          customBackgrounds: latestUser.customBackgrounds ?? base.customBackgrounds,
          glassOpacity: latestUser.glassOpacity ?? base.glassOpacity,
          glassBlur: latestUser.glassBlur ?? base.glassBlur,
          navOrder: latestUser.navOrder ?? base.navOrder,
          navHidden: latestUser.navHidden ?? base.navHidden,
          water: latestDaily.water ?? base.water,
          rituals: latestDaily.rituals ?? base.rituals,
          weight: latestDaily.weight ?? base.weight,
          streak: latestUser.streak ?? base.streak,
          streakDate: latestUser.streakDate ?? base.streakDate,
          primaryObjective: latestDaily.primaryObjective ?? base.primaryObjective,
          lastVisit: todayStr(),
        };
        lastSyncedRef.current = serialize(merged);
        return merged;
      });
    };

    const markFresh = (which: 'user' | 'daily') => {
      freshRef.current[which] = true;
      hydratedRef.current = freshRef.current.user && freshRef.current.daily;
    };

    // Ignore snapshots from our own not-yet-acknowledged writes to avoid clobbering.
    const unsubUser = onSnapshot(
      userRef,
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        latestUser = snap.data() ?? {};
        if (!snap.metadata.fromCache) markFresh('user');
        mergeRemote();
      },
      (err) => console.warn('[sync] user doc listener error:', err.message),
    );

    const unsubDaily = onSnapshot(
      dailyRef,
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        latestDaily = snap.data() ?? {};
        if (!snap.metadata.fromCache) markFresh('daily');
        mergeRemote();
      },
      (err) => console.warn('[sync] daily doc listener error:', err.message),
    );

    // The listeners above only report a doc again when its data changes, so on
    // a device whose cache already matches the server the switch from cached
    // to fresh is never announced and writes would never start. Ask the server
    // directly once (and again when the device comes back online). A listener
    // that got there first wins: its copy is at least as new.
    let cancelled = false;
    const fetchFresh = (which: 'user' | 'daily', ref: DocumentReference) => {
      if (freshRef.current[which]) return;
      getDocFromServer(ref)
        .then((snap) => {
          if (cancelled || freshRef.current[which]) return;
          if (which === 'user') latestUser = snap.data() ?? {};
          else latestDaily = snap.data() ?? {};
          markFresh(which);
          mergeRemote();
        })
        .catch((err: Error) => console.warn(`[sync] ${which} doc not reachable yet, not saving to the cloud until it is:`, err.message));
    };
    const loadFresh = () => {
      fetchFresh('user', userRef);
      fetchFresh('daily', dailyRef);
    };
    loadFresh();
    window.addEventListener('online', loadFresh);

    return () => {
      cancelled = true;
      window.removeEventListener('online', loadFresh);
      unsubUser();
      unsubDaily();
    };
  }, [uid]);

  // Persist local changes: always to the cache, debounced to Firestore.
  useEffect(() => {
    if (!state) return;

    const cacheKey = uid ? `ascend_state_${uid}` : 'ascend_state_guest';
    localStorage.setItem(cacheKey, JSON.stringify(state));

    if (!uid || !hydratedRef.current) return;

    const payload = serialize(state);
    if (payload === lastSyncedRef.current) return; // nothing new / avoids echo

    const timeout = setTimeout(async () => {
      lastSyncedRef.current = payload;
      const p = syncPayload(state);
      try {
        await setDoc(
          doc(db, 'users', uid),
          {
            tasks: p.tasks,
            ideas: p.ideas,
            visionBoard: p.visionBoard,
            points: p.points,
            wishes: p.wishes,
            showWishes: p.showWishes,
            streak: p.streak,
            streakDate: p.streakDate,
            features: p.features,
            jarvisPrefs: p.jarvisPrefs,
            finance: p.finance,
            journal: p.journal,
            setupComplete: p.setupComplete,
            displayName: p.displayName,
            atmosphereMode: p.atmosphereMode,
            customBackgrounds: p.customBackgrounds,
            glassOpacity: p.glassOpacity,
            glassBlur: p.glassBlur,
            navOrder: p.navOrder,
            navHidden: p.navHidden,
          },
          { merge: true },
        );
        await setDoc(
          doc(db, 'users', uid, 'dailyStates', todayStr()),
          {
            water: p.water,
            rituals: p.rituals,
            weight: p.weight,
            primaryObjective: p.primaryObjective,
          },
          { merge: true },
        );
      } catch (err) {
        console.warn('[sync] write failed (offline or rules):', (err as Error).message);
      }
    }, 800);

    return () => clearTimeout(timeout);
  }, [state, uid]);

  const updateState = useCallback((updater: (prev: OSState) => OSState) => {
    setState((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      const gained = accruePoints(prev, next);
      return gained > 0 ? { ...next, points: (next.points ?? 0) + gained } : next;
    });
  }, []);

  return { state, updateState };
}
