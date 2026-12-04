/**
 * Pure helpers for the Reels Library: normalising Muse's docs, tabs and their
 * counts, tag/search filtering, sorting and link safety. No Firebase or React
 * here, so it runs under plain `tsx` in logic.test.ts.
 */
import {
  CLAIM_STATUSES,
  DO_NOW,
  REEL_BUCKETS,
  SIDES,
  type ClaimStatus,
  type DivisionSides,
  type DoNow,
  type Reel,
  type ReelBucket,
  type ReelCategory,
  type ReelClaim,
  type ReelLink,
  type LifeSide,
  type ReelSource,
  type Side,
} from './types';

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** ISO string, or a Firestore Timestamp (anything with toDate()) turned into one. */
function isoOrNull(v: unknown): string | null {
  if (typeof v === 'string') {
    const d = new Date(v);
    return v.trim() && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
  }
  if (v && typeof (v as { toDate?: unknown }).toDate === 'function') {
    const d = (v as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

const asObjects = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [];

/** Tags are compared lower-case, so `MCP` and `mcp` are one chip. */
export const normTag = (t: string): string => t.trim().replace(/^#/, '').toLowerCase();

/**
 * Turns a raw Firestore doc into a fully typed reel. Muse writes these, so any
 * field may be missing or the wrong type; a bad field falls back to an empty
 * value rather than breaking the page.
 */
export function normalizeReel(id: string, raw: Record<string, unknown>): Reel {
  const score = typeof raw.score === 'number' && Number.isFinite(raw.score) ? Math.max(0, Math.min(10, raw.score)) : null;
  const bucket = REEL_BUCKETS.includes(raw.bucket as ReelBucket) ? (raw.bucket as ReelBucket) : null;
  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.filter((t): t is string => typeof t === 'string').map(normTag).filter(Boolean))]
    : [];
  const claims: ReelClaim[] = asObjects(raw.claims)
    .map((c) => ({
      claim: str(c.claim),
      status: (CLAIM_STATUSES.includes(c.status as ClaimStatus) ? c.status : 'unverified') as ClaimStatus,
      evidence: str(c.evidence),
    }))
    .filter((c) => c.claim);
  const sources: ReelSource[] = asObjects(raw.sources)
    .map((s) => ({ label: str(s.label), url: str(s.url) }))
    .filter((s) => s.url || s.label);
  const links: ReelLink[] = asObjects(raw.links)
    .map((l) => ({ label: str(l.label), url: str(l.url) || null, paid: l.paid === true, note: str(l.note) }))
    .filter((l) => l.label || l.url);
  return {
    id,
    igUrl: str(raw.igUrl),
    title: str(raw.title) || '(untitled reel)',
    author: str(raw.author),
    sharedAt: isoOrNull(raw.sharedAt),
    bucket,
    subcat: str(raw.subcat),
    tags,
    score,
    isBS: raw.isBS === true,
    oneLine: str(raw.oneLine),
    whatItIs: str(raw.whatItIs),
    verdict: str(raw.verdict),
    claims,
    sources,
    nextAction: str(raw.nextAction),
    status: raw.status === 'pending' ? 'pending' : 'ready',
    links,
    forYou: str(raw.forYou),
    archived: raw.archived === true,
    reevalRequested: raw.reevalRequested === true,
    reevalRequestedAt: isoOrNull(raw.reevalRequestedAt),
    deadline: dayOrNull(raw.deadline),
    whyGood: str(raw.whyGood),
    howToUse: str(raw.howToUse),
    doNow: DO_NOW.includes(str(raw.doNow).toLowerCase() as DoNow) ? (str(raw.doNow).toLowerCase() as DoNow) : null,
    doNowWhy: str(raw.doNowWhy),
  };
}

/** A calendar day as YYYY-MM-DD: taken as written from a string, or the IST day of a Timestamp. */
function dayOrNull(v: unknown): string | null {
  if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}/.test(v.trim()) ? v.trim().slice(0, 10) : null;
  const iso = isoOrNull(v);
  return iso ? istDay(new Date(iso)) : null;
}

/** The IST calendar day of a moment, as YYYY-MM-DD. */
export const istDay = (d: Date): string => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

// --- Tabs ----------------------------------------------------------------------

export type TabId = 'all' | 'top' | 'bs' | ReelBucket;

/** "Top rated" means a score of 8 or more. */
export const TOP_SCORE = 8;

export const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'top', label: '⭐ Top rated' },
  { id: 'bs', label: '🚩 BS / misleading' },
  ...REEL_BUCKETS.map((b) => ({ id: b as TabId, label: b })),
];

export function inTab(r: Reel, tab: TabId): boolean {
  if (tab === 'all') return true;
  if (tab === 'top') return r.score !== null && r.score >= TOP_SCORE && !r.isBS;
  if (tab === 'bs') return r.isBS;
  return r.bucket === tab;
}

export function countTabs(reels: Reel[]): Record<TabId, number> {
  const out = Object.fromEntries(TABS.map((t) => [t.id, 0])) as Record<TabId, number>;
  for (const r of reels) for (const t of TABS) if (inTab(r, t.id)) out[t.id] += 1;
  return out;
}

// --- Filter and sort -----------------------------------------------------------

export interface ReelFilters {
  tab: TabId;
  /** Lower-case tag; when set it filters across every bucket and ignores the tab. */
  tag: string | null;
  search: string;
}

export const EMPTY_FILTERS: ReelFilters = { tab: 'all', tag: null, search: '' };

/** Every word must appear somewhere in title, author, tags or the review text. */
export function matchesSearch(r: Reel, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = [r.title, r.author, r.tags.join(' '), r.oneLine, r.whatItIs, r.verdict].join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function matchesFilters(r: Reel, f: ReelFilters): boolean {
  if (f.tag ? !r.tags.includes(f.tag) : !inTab(r, f.tab)) return false;
  return matchesSearch(r, f.search);
}

export type SortMode = 'newest' | 'score';

const time = (r: Reel) => (r.sharedAt ? Date.parse(r.sharedAt) : 0);

/** Newest first; by score puts unrated reels last, ties broken by newest. */
export function sortReels(reels: Reel[], mode: SortMode): Reel[] {
  return [...reels].sort((a, b) => {
    if (mode === 'score') {
      const d = (b.score ?? -1) - (a.score ?? -1);
      if (d !== 0) return d;
    }
    return time(b) - time(a) || a.title.localeCompare(b.title);
  });
}

// --- Display -------------------------------------------------------------------

/**
 * What the reel is about, in one line: `oneLine`, else the first sentence of
 * `whatItIs`, else the title. Never empty.
 */
export function headlineOf(r: Pick<Reel, 'oneLine' | 'whatItIs' | 'title'>): string {
  if (r.oneLine) return r.oneLine;
  const first = r.whatItIs.match(/^[\s\S]*?[.!?](?=\s|$)/)?.[0].trim() || r.whatItIs;
  return first || r.title;
}

export type ScoreTone = 'high' | 'mid' | 'low' | 'none';

export function scoreTone(score: number | null): ScoreTone {
  if (score === null) return 'none';
  if (score >= TOP_SCORE) return 'high';
  if (score >= 5) return 'mid';
  return 'low';
}

/** Only http(s) links are ever rendered, so a doc can't inject `javascript:`. */
export function safeLink(link: string): string | null {
  if (!link) return null;
  try {
    const url = new URL(link);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

// --- Divisions and subcategories ---------------------------------------------

export const OTHER_SUBCAT = 'Other';

export interface Division {
  bucket: ReelBucket;
  count: number;
  topScore: number | null;
  /** Distinct subcats, biggest first. */
  subcats: string[];
}

export function divisions(reels: Reel[]): Division[] {
  return REEL_BUCKETS.map((bucket) => {
    const mine = reels.filter((r) => r.bucket === bucket);
    const scores = mine.map((r) => r.score).filter((s): s is number => s !== null);
    return {
      bucket,
      count: mine.length,
      topScore: scores.length ? Math.max(...scores) : null,
      subcats: groupBy(mine, (r) => r.subcat, 'score').map((g) => g.name),
    };
  });
}

export interface ReelGroup {
  name: string;
  reels: Reel[];
  /** Set for Claude-lane sections (their reelCats id). */
  id?: string;
}

/**
 * Groups reels into headed sections: biggest section first, ties by name,
 * an empty key always last as "Other". Nothing is hardcoded, so new subcats
 * Muse adds show up on their own.
 */
export function groupBy(reels: Reel[], key: (r: Reel) => string, sort: SortMode): ReelGroup[] {
  const map = new Map<string, Reel[]>();
  for (const r of reels) {
    const k = key(r).trim();
    map.set(k, [...(map.get(k) ?? []), r]);
  }
  return [...map.entries()]
    .sort(([a, ra], [b, rb]) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || rb.length - ra.length || a.localeCompare(b))
    .map(([k, list]) => ({ name: k || OTHER_SUBCAT, reels: sortReels(list, sort) }));
}

/** Most used tags across the library, for the chips on the home view. */
export function topTags(reels: Reel[], limit = 16): { tag: string; count: number }[] {
  const n = new Map<string, number>();
  for (const r of reels) for (const t of r.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

/**
 * Instagram's embed page for a reel or post: /reel/CODE/ -> /reel/CODE/embed/,
 * /p/CODE/ -> /p/CODE/embed/. Null for anything that isn't an Instagram
 * reel/post link, so the page shows its fallback instead of a broken frame.
 */
export function embedUrl(igUrl: string): string | null {
  const safe = safeLink(igUrl);
  if (!safe) return null;
  const u = new URL(safe);
  if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/(?:[\w.]+\/)?(reels?|p|tv)\/([A-Za-z0-9_-]+)/);
  if (!m) return null;
  const kind = m[1] === 'p' ? 'p' : m[1] === 'tv' ? 'tv' : 'reel';
  return `https://www.instagram.com/${kind}/${m[2]}/embed/`;
}

// --- Work / Personal and JasMehr's own categories -----------------------------

/** Where each Muse division sits until he moves it. */
export const DEFAULT_DIVISION_SIDE: Record<ReelBucket, LifeSide> = {
  Opportunities: 'work',
  'Claude & Coding': 'work',
  'Video & Animation': 'work',
  'AI Models & Agents': 'work',
  'Business & Creator': 'work',
  'Trading & Finance': 'personal',
  'Desktop, Voice & Home': 'personal',
  'Deals & Shopping': 'personal',
  'Entertainment & Explainers': 'personal',
};

export const CAT_NAME_MAX = 40;

/** Trimmed, single-spaced, at most CAT_NAME_MAX characters. */
export const cleanCatName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, CAT_NAME_MAX);

const asSide = (v: unknown): Side | null => (SIDES.includes(v as Side) ? (v as Side) : null);

export function normalizeCategory(id: string, raw: Record<string, unknown>): ReelCategory {
  return {
    id,
    name: cleanCatName(str(raw.name)) || 'Untitled',
    side: asSide(raw.side) ?? 'personal',
    reelIds: Array.isArray(raw.reelIds) ? [...new Set(raw.reelIds.filter((x): x is string => typeof x === 'string'))] : [],
  };
}

export function normalizeDivisionSides(raw: Record<string, unknown> | undefined): DivisionSides {
  const out: DivisionSides = {};
  for (const b of REEL_BUCKETS) {
    const s = asSide(raw?.[b]);
    if (s && s !== 'claude') out[b] = s;
  }
  return out;
}

export const divisionSide = (bucket: ReelBucket, prefs: DivisionSides): LifeSide => prefs[bucket] ?? DEFAULT_DIVISION_SIDE[bucket];

/**
 * The Claude lane's sections, in the order the lane shows them: what a Claude
 * reel is for. Fixed ids so Muse can sort reels into them (Admin SDK);
 * JasMehr can rename, delete or add more. A section is recognised by its
 * `purpose-` id, whatever its `side` says.
 */
export const CLAUDE_PURPOSES: { id: string; name: string; side: Side }[] = [
  { id: 'purpose-save-money', name: 'Save money', side: 'claude' },
  { id: 'purpose-do-more', name: 'Make Claude do more', side: 'claude' },
  { id: 'purpose-fun', name: 'Fun & personal builds', side: 'claude' },
  { id: 'purpose-earn', name: 'Earn money', side: 'claude' },
  { id: 'purpose-free-alternatives', name: 'Free alternatives to paid software', side: 'claude' },
  { id: 'purpose-learn', name: 'Learn & level up', side: 'claude' },
  { id: 'purpose-setups-hosting', name: 'Setups & self-hosting', side: 'work' },
  { id: 'purpose-news', name: 'News & updates', side: 'work' },
  { id: 'purpose-warnings', name: 'Scams & warnings', side: 'work' },
];
export const isPurposeId = (id: string): boolean => id.startsWith('purpose-');
export const UNSORTED_LANE = 'Unsorted — waiting for Muse';
const PURPOSE_ORDER = new Map(CLAUDE_PURPOSES.map((p, i) => [p.id, i]));
const SIDE_ORDER: Record<Side, number> = { work: 0, personal: 1, claude: 2 };

/** Work, then Personal, then Claude (its built-in sections in their set order), each by name. */
export const sortCategories = (cats: ReelCategory[]): ReelCategory[] =>
  [...cats].sort(
    (a, b) =>
      SIDE_ORDER[a.side] - SIDE_ORDER[b.side] ||
      (PURPOSE_ORDER.get(a.id) ?? 99) - (PURPOSE_ORDER.get(b.id) ?? 99) ||
      a.name.localeCompare(b.name),
  );

/** reel id -> the categories it is in. */
export function categoryIndex(cats: ReelCategory[]): Map<string, ReelCategory[]> {
  const map = new Map<string, ReelCategory[]>();
  for (const c of sortCategories(cats)) for (const id of c.reelIds) map.set(id, [...(map.get(id) ?? []), c]);
  return map;
}

/**
 * A reel's Work/Personal side(s): his own Work or Personal categories decide
 * when it has any (it can be both, e.g. Anime + Claude); otherwise its Muse
 * division does. A reel with neither shows on both, so nothing is ever hidden
 * by accident. Claude sections don't move a reel between Work and Personal.
 */
export function sidesOf(reel: Pick<Reel, 'bucket'>, cats: ReelCategory[], prefs: DivisionSides): LifeSide[] {
  const life = cats.filter((c): c is ReelCategory & { side: LifeSide } => c.side !== 'claude' && !isPurposeId(c.id));
  if (life.length) return [...new Set(life.map((c) => c.side))];
  return reel.bucket ? [divisionSide(reel.bucket, prefs)] : ['work', 'personal'];
}

const CLAUDE_TAG = /^(claude|claude-?code|claude-?ai|anthropic|mcp|claude-?md)$/;

/** Muse's Claude & Coding reels live only in the Claude lane. */
export const isClaudeFirst = (reel: Pick<Reel, 'bucket'>): boolean => reel.bucket === 'Claude & Coding';

/**
 * Whether a reel belongs in the Claude lane: Muse's Claude & Coding bucket, a
 * Claude tag, a Claude section, or any of his categories that is Claude-side
 * or named Claude. Tag-only Claude reels from other buckets show in both.
 */
export function isClaudeReel(reel: Pick<Reel, 'bucket' | 'tags'>, cats: ReelCategory[]): boolean {
  return (
    isClaudeFirst(reel) ||
    reel.tags.some((t) => CLAUDE_TAG.test(t)) ||
    cats.some((c) => isPurposeId(c.id) || c.side === 'claude' || /claude/i.test(c.name))
  );
}

export type SideFilter = 'all' | Side;

/** All / Work / Personal never show a Claude-first reel; the Claude lane shows every Claude reel. */
export const inSide = (reel: Pick<Reel, 'bucket' | 'tags'>, side: SideFilter, cats: ReelCategory[], prefs: DivisionSides): boolean =>
  side === 'claude'
    ? isClaudeReel(reel, cats)
    : !isClaudeFirst(reel) && (side === 'all' || sidesOf(reel, cats, prefs).includes(side));

/**
 * The Claude lane: one group per existing section in CLAUDE_PURPOSES order
 * (empty ones too, so every header shows), then every Claude reel in no
 * section under UNSORTED_LANE. A reel in two sections shows in both.
 */
export function claudeLane(reels: Reel[], cats: ReelCategory[], sort: SortMode): ReelGroup[] {
  const byId = new Map(cats.map((c) => [c.id, c]));
  const inAny = new Set<string>();
  const groups: ReelGroup[] = [];
  for (const p of CLAUDE_PURPOSES) {
    const c = byId.get(p.id);
    if (!c) continue;
    const ids = new Set(c.reelIds);
    const list = reels.filter((r) => ids.has(r.id));
    list.forEach((r) => inAny.add(r.id));
    groups.push({ id: c.id, name: c.name, reels: sortReels(list, sort) });
  }
  groups.push({ id: 'unsorted', name: UNSORTED_LANE, reels: sortReels(reels.filter((r) => !inAny.has(r.id)), sort) });
  return groups;
}

/** The test doc used to prove the re-eval flow; never counted. */
const REEVAL_TEST_ID = 'zz-bs-test';

/** Reels waiting for Muse's re-check, most recently requested first. */
export const reevalQueue = (reels: Reel[]): Reel[] =>
  reels
    .filter((r) => r.reevalRequested && r.id !== REEVAL_TEST_ID)
    .sort((a, b) => (b.reevalRequestedAt ?? '').localeCompare(a.reevalRequestedAt ?? ''));

/**
 * Inside a category or Claude section: Not BS first, then reels that point at
 * something paid, then BS. Empty groups are left out.
 */
export function verdictGroups(reels: Reel[], sort: SortMode): ReelGroup[] {
  const bs = reels.filter((r) => r.isBS);
  const paid = reels.filter((r) => !r.isBS && r.links.some((l) => l.paid));
  const clean = reels.filter((r) => !r.isBS && !r.links.some((l) => l.paid));
  return [
    { id: 'not-bs', name: 'Not BS', reels: sortReels(clean, sort) },
    { id: 'paid', name: 'Paid', reels: sortReels(paid, sort) },
    { id: 'bs', name: 'BS', reels: sortReels(bs, sort) },
  ].filter((g) => g.reels.length > 0);
}

/**
 * The task "Implement" sends to Muse: do what this reel shows, adapted to
 * JasMehr's setup, safely. Plain text, no dashes, so Muse reads it as-is.
 */
export function implementTask(r: Reel): string {
  const lines = [
    `Implement this reel for JasMehr: "${r.title}"${r.author ? ` by ${r.author}` : ''}.`,
    r.igUrl ? `Reel: ${r.igUrl}` : '',
    `Ascend reel id: ${r.id}`,
    r.whatItIs ? `What it is: ${r.whatItIs}` : '',
    r.forYou || r.verdict ? `Your verdict for him: ${r.forYou || r.verdict}` : '',
    r.nextAction ? `Next action you suggested: ${r.nextAction}` : '',
    r.links.length
      ? `Tools it mentions: ${r.links.map((l) => `${l.label}${l.paid ? ' (PAID)' : ''}${l.url ? ` ${l.url}` : ''}${l.note ? `: ${l.note}` : ''}`).join('; ')}`
      : '',
    '',
    'Do what the reel shows, adapted to his real setup (his Claude subscription, his PCs, Muse plus Ascend, his projects). First check it is real, safe and worth it; if it is not, tell him why and stop.',
    'Do not pay for, subscribe to or sign up for anything, and do not share his details, without asking him first. Prefer free options.',
    'If it needs his laptop, use the laptop bridge job flow. When done, tell him what you did and what is left for him, and update the nextAction of this reel with the result.',
  ];
  return lines.filter((l, i) => l !== '' || i === 7).join('\n');
}

/** The first `n` sentences of a text (whole text when shorter), for short previews. */
export function firstSentences(text: string, n = 3): string {
  // Split only where . ! ? is followed by a space, so "$8.79" stays whole.
  const parts = text.trim().split(/(?<=[.!?])\s+/);
  return parts.length > n ? parts.slice(0, n).join(' ') : text.trim();
}

export type QuickCall = 'asap' | 'worth' | 'crap' | 'unrated';

/**
 * The one-word call Swipe Review shows: BS, a NO / SKIP from Muse's FOR YOU,
 * or a score under 5 is crap; 8 or more is do-ASAP; the rest is worth it.
 * Unscored reels take their call from FOR YOU, else show as unrated.
 */
export function quickCall(r: Pick<Reel, 'isBS' | 'forYou' | 'score'>): QuickCall {
  if (r.isBS) return 'crap';
  const call = r.forYou.match(/^\s*(yes|no|skip)\b/i)?.[1]?.toLowerCase();
  if (call === 'no' || call === 'skip') return 'crap';
  if (r.score === null) return call === 'yes' ? 'worth' : 'unrated';
  if (r.score >= TOP_SCORE) return 'asap';
  if (r.score >= 5) return 'worth';
  return 'crap';
}


// --- Swipe Review v10: deadlines, the card's answers, decks -----------------------

export interface ReelDeadline {
  /** Last live day, YYYY-MM-DD. */
  day: string;
  /** Whole days from today (IST); negative once it has passed. */
  daysLeft: number;
  ended: boolean;
  /** "Ends today", "3 days left · 7 Dec", "Ended 28 Feb 2025". */
  label: string;
  /** Muse wrote it, or it was read out of the reel's own text. */
  from: 'muse' | 'text';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
// A date only counts when a deadline word sits right before it, so "(shared 2025-03-01)" or a launch date is not one.
const DEADLINE_WORD =
  '\\b(?:deadline|apply\\s+(?:by|before)|register\\s+(?:by|before)|registrations?\\s+(?:close[sd]?|closing|ends?)|applications?\\s+(?:close[sd]?|closing|due|ends?)|submit\\s+(?:by|before)|closing|close[sd]?(?:\\s+on)?|ends?(?:\\s+on)?|ending|until|till|valid\\s+(?:till|until|through)|expires?(?:\\s+on)?|expiring|last\\s+(?:date|day)(?:\\s+to\\s+\\w+)?)';
const DEADLINE_RE = new RegExp(
  `${DEADLINE_WORD}[\\s:,\\-–—]*(?:on\\s+|is\\s+|the\\s+)?(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON}(?:,?\\s+(\\d{4}))?|${MON}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?|(\\d{4})-(\\d{2})-(\\d{2}))`,
  'i',
);

const pad2 = (n: number) => String(n).padStart(2, '0');
const dayNumber = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86_400_000;

/**
 * Finds a deadline in free text: a deadline word followed by a date. A date
 * without a year takes the year it was shared in, or the next one if that
 * would put it before the share date. Returns YYYY-MM-DD or null.
 */
export function deadlineFromText(text: string, sharedAt: string | null): string | null {
  const m = DEADLINE_RE.exec(text);
  if (!m) return null;
  let y: number | null;
  let mo: number;
  let d: number;
  if (m[1]) {
    d = +m[1];
    mo = MONTHS.indexOf(m[2].toLowerCase().slice(0, 3));
    y = m[3] ? +m[3] : null;
  } else if (m[4]) {
    mo = MONTHS.indexOf(m[4].toLowerCase().slice(0, 3));
    d = +m[5];
    y = m[6] ? +m[6] : null;
  } else {
    y = +m[7];
    mo = +m[8] - 1;
    d = +m[9];
  }
  if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;
  if (y === null) {
    const ref = sharedAt ? istDay(new Date(sharedAt)) : istDay(new Date());
    y = +ref.slice(0, 4);
    if (dayNumber(`${y}-${pad2(mo + 1)}-${pad2(d)}`) < dayNumber(ref)) y += 1;
  }
  return `${y}-${pad2(mo + 1)}-${pad2(d)}`;
}

const shortDay = (day: string, withYear: boolean) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** The reel's deadline: Muse's field first, else one read out of its text. Null when it has none. */
export function reelDeadline(
  r: Pick<Reel, 'deadline' | 'title' | 'oneLine' | 'whatItIs' | 'verdict' | 'nextAction' | 'forYou' | 'sharedAt'>,
  now: Date = new Date(),
): ReelDeadline | null {
  const fromMuse = r.deadline;
  const day = fromMuse ?? deadlineFromText([r.title, r.oneLine, r.whatItIs, r.nextAction, r.forYou, r.verdict].join(' \n '), r.sharedAt);
  if (!day) return null;
  const today = istDay(now);
  const daysLeft = Math.round(dayNumber(day) - dayNumber(today));
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  const label =
    daysLeft < 0
      ? `Ended ${shortDay(day, true)}`
      : daysLeft === 0
        ? 'Ends today'
        : daysLeft === 1
          ? 'Ends tomorrow'
          : `${daysLeft} days left · ${shortDay(day, !sameYear)}`;
  return { day, daysLeft, ended: daysLeft < 0, label, from: fromMuse ? 'muse' : 'text' };
}

/** FOR YOU without its YES / NO / SKIP lead-in, e.g. "NO — a paid tool" gives "a paid tool". */
const forYouReason = (forYou: string) => forYou.replace(/^\s*(yes|no|skip|maybe)\b[\s:,.\-–—]*/i, '').trim();
const firstSentence = (text: string) => firstSentences(text, 1);
const capitalise = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export interface CardAnswers {
  /** "What's good" for a reel worth doing, "Why not" for a skip. */
  whyLabel: string;
  why: string;
  use: string;
  now: { call: 'now' | 'later' | 'no'; label: string; reason: string };
}

/**
 * The three answers under a reel in Swipe Review. Muse's own fields win; until
 * Muse fills them: why from FOR YOU or the verdict, how from the next action,
 * and "do it now" from the call and the deadline.
 */
export function cardAnswers(r: Reel, deadline: ReelDeadline | null): CardAnswers {
  const call = quickCall(r);
  const skip = call === 'crap' || r.doNow === 'skip';
  const why = capitalise(r.whyGood || firstSentence(forYouReason(r.forYou)) || firstSentence(r.verdict) || r.oneLine);
  const use = r.howToUse || firstSentence(r.nextAction);

  let now: CardAnswers['now'];
  if (r.doNow) {
    const label = r.doNow === 'now' ? 'Yes, now' : r.doNow === 'later' ? 'Later' : 'No';
    now = { call: r.doNow === 'skip' ? 'no' : r.doNow, label, reason: r.doNowWhy };
  } else if (deadline?.ended) {
    now = { call: 'no', label: 'Too late', reason: 'The deadline has passed.' };
  } else if (skip) {
    now = { call: 'no', label: 'No', reason: '' };
  } else if (deadline && deadline.daysLeft <= 7) {
    now = { call: 'now', label: 'Yes, now', reason: deadline.daysLeft <= 1 ? 'It closes very soon.' : `It closes in ${deadline.daysLeft} days.` };
  } else if (call === 'asap') {
    now = { call: 'now', label: 'Yes, now', reason: 'Muse rated it 8 or more.' };
  } else if (call === 'worth') {
    now = { call: 'later', label: 'Later', reason: deadline ? `Before ${deadline.label.split('· ').pop()}.` : 'When you have a free hour.' };
  } else {
    now = { call: 'later', label: 'Not sure yet', reason: 'Muse has not rated it.' };
  }
  return { whyLabel: skip ? 'Why not' : "What's good", why, use, now };
}

export type DeckId = 'ending' | 'ended' | 'asap' | 'worth' | 'unrated' | 'crap' | 'all' | 'kept' | `div:${ReelBucket}` | 'other';

export interface Deck {
  id: DeckId;
  label: string;
  hint: string;
  reels: Reel[];
}

/**
 * Swipe Review's decks. Every reel not yet kept is in All and in its
 * division. Reels with a deadline are taken out of the quality decks into
 * Ending soon (soonest first) or Already ended, so they are seen on their own.
 */
export function swipeDecks(pool: Reel[], kept: ReadonlySet<string>, now: Date = new Date()): { types: Deck[]; groups: Deck[]; kept: Deck } {
  const dl = new Map(pool.map((r) => [r.id, reelDeadline(r, now)]));
  const open = pool.filter((r) => !kept.has(r.id));
  const byScore = (list: Reel[]) => sortReels(list, 'score');
  const soonestFirst = (list: Reel[]) =>
    [...list].sort((a, b) => (dl.get(a.id)?.day ?? '9999').localeCompare(dl.get(b.id)?.day ?? '9999'));
  const ending = soonestFirst(open.filter((r) => dl.get(r.id) && !dl.get(r.id)?.ended));
  const ended = [...open.filter((r) => dl.get(r.id)?.ended)].sort((a, b) => (dl.get(b.id)?.day ?? '').localeCompare(dl.get(a.id)?.day ?? ''));
  const undated = open.filter((r) => !dl.get(r.id));
  const ofCall = (c: QuickCall) => byScore(undated.filter((r) => quickCall(r) === c));
  // All: what still matters first (live deadlines), then the rest by score, ended ones last.
  const all = [...ending, ...byScore(undated), ...ended];
  const types: Deck[] = [
    { id: 'ending', label: '⏰ Ending soon', hint: 'Only live till a date. Soonest first.', reels: ending },
    { id: 'ended', label: '⌛ Already ended', hint: 'Their date has passed. Quick discards.', reels: ended },
    { id: 'asap', label: '🔥 Do ASAP', hint: 'Muse rated these 8 or more.', reels: ofCall('asap') },
    { id: 'worth', label: '👍 Worth it', hint: 'Good, not urgent.', reels: ofCall('worth') },
    { id: 'unrated', label: '❔ Not rated yet', hint: 'Muse has not scored these.', reels: ofCall('unrated') },
    { id: 'crap', label: '💩 Crap', hint: 'BS, a no from Muse, or under 5.', reels: ofCall('crap') },
    { id: 'all', label: 'Everything', hint: 'All of the above in one go.', reels: all },
  ];
  const groups: Deck[] = [...REEL_BUCKETS.map((b) => ({ id: `div:${b}` as DeckId, label: b, hint: '', reels: all.filter((r) => r.bucket === b) })),
    { id: 'other' as DeckId, label: 'Other', hint: '', reels: all.filter((r) => r.bucket === null) },
  ].filter((d) => d.reels.length > 0);
  const keptDeck: Deck = { id: 'kept', label: '✅ Kept', hint: 'Ones you kept. Swipe again to change your mind.', reels: byScore(pool.filter((r) => kept.has(r.id))) };
  return { types, groups, kept: keptDeck };
}
