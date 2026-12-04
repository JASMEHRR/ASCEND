/**
 * Reels live at `users/{uid}/reels/{id}`, one doc per Instagram reel JasMehr
 * sent to Muse for review.
 *
 * Muse (his separate agent) writes and updates every field through its own
 * Admin SDK credentials. The browser may only flip `archived` and delete a
 * reel (firestore.rules enforces that split); it never creates one or edits
 * Muse's fields.
 */

export const REEL_BUCKETS = [
  'Opportunities',
  'Claude & Coding',
  'Video & Animation',
  'AI Models & Agents',
  'Trading & Finance',
  'Desktop, Voice & Home',
  'Business & Creator',
  'Deals & Shopping',
  'Entertainment & Explainers',
] as const;
export type ReelBucket = (typeof REEL_BUCKETS)[number];

export const CLAIM_STATUSES = ['confirmed', 'disputed', 'unverified'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export interface ReelClaim {
  claim: string;
  status: ClaimStatus;
  evidence: string;
}

export interface ReelSource {
  label: string;
  url: string;
}

/** Every product, repo, tool or service a reel mentions. */
export interface ReelLink {
  label: string;
  /** Null when there is nothing to open (a subscription, an offline store). */
  url: string | null;
  paid: boolean;
  /** The catch: price, renewal, beta status, "#ad". */
  note: string;
}

export interface Reel {
  id: string;
  igUrl: string;
  title: string;
  author: string;
  /** ISO string; Muse writes a Firestore Timestamp, normalised on read. */
  sharedAt: string | null;
  /** Null when Muse wrote a bucket outside the fixed list; shows under All only. */
  bucket: ReelBucket | null;
  /** Subcategory inside the bucket, chosen by Muse; '' when missing. */
  subcat: string;
  tags: string[];
  /** 0 to 10, or null when unrated. */
  score: number | null;
  isBS: boolean;
  oneLine: string;
  whatItIs: string;
  verdict: string;
  claims: ReelClaim[];
  sources: ReelSource[];
  nextAction: string;
  status: 'ready' | 'pending';
  links: ReelLink[];
  /** Muse's verdict on whether this reel helps JasMehr; '' until backfilled. */
  forYou: string;
  /** Set from the page; archived reels leave every view except Archived. */
  archived: boolean;
  /**
   * Set from the page ("Not BS — re-evaluate") together with isBS = false.
   * Muse re-researches the reel, writes the new review and clears it; the
   * page never clears it.
   */
  reevalRequested: boolean;
  reevalRequestedAt: string | null;
  /**
   * The answers Swipe Review shows under the reel, written by Muse (brief
   * section 11). Optional: until Muse fills them, the card falls back to the
   * verdict, FOR YOU and next action.
   * deadline: last day the reel's offer, opening or deal is live, as
   * YYYY-MM-DD (IST); null when it is not time-limited or not known.
   */
  deadline: string | null;
  /** One line: what is good about it (or, for a skip, why not). */
  whyGood: string;
  /** One line: how he could use it. */
  howToUse: string;
  /** Muse's "do it now?" call, with a short reason. */
  doNow: DoNow | null;
  doNowWhy: string;
}

export const DO_NOW = ['now', 'later', 'skip'] as const;
export type DoNow = (typeof DO_NOW)[number];

/**
 * Where a reel belongs; the Reels page can show one at a time. Work and
 * Personal split life; Claude is its own lane, divided by what the reel is
 * for (save money, make Claude do more...).
 */
export const SIDES = ['work', 'personal', 'claude'] as const;
export type Side = (typeof SIDES)[number];
/** The two halves Muse's buckets are split into. */
export type LifeSide = Exclude<Side, 'claude'>;

/**
 * JasMehr's own category (Anime, Claude...), at `users/{uid}/reelCats/{id}`.
 * Written only from the app; Muse never touches it, so a reel Muse rewrites
 * keeps its categories. A reel can sit in several.
 */
export interface ReelCategory {
  id: string;
  name: string;
  side: Side;
  reelIds: string[];
}

/** Work/Personal per Muse division, at `users/{uid}/reelPrefs/sides`; unset ones use the defaults. */
export type DivisionSides = Partial<Record<ReelBucket, LifeSide>>;
