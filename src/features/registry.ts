import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Activity,
  Lightbulb,
  Eye,
  ShoppingCart,
  CalendarClock,
  Sparkles,
  NotebookPen,
  Mail,
  LineChart,
  Puzzle,
  Blocks,
  CalendarDays,
  CalendarCheck,
  Briefcase,
  Film,
  House,
} from 'lucide-react';
import type { OSState } from '../types';

/**
 * The single source of truth for every toggleable module in the OS.
 *
 * Adding a feature = adding one entry here. The sidebar, mobile nav, settings
 * panel, and Jarvis's system awareness all derive from this registry, so new
 * modules slot into the toggle framework without touching those call sites.
 */
export type FeatureId =
  // Existing, shipped modules (each maps to a main-nav view).
  | 'dashboard'
  | 'physio'
  | 'business'
  | 'vision'
  | 'buy_list'
  // v2 flagship modules — registered now, built incrementally.
  | 'planning'
  | 'insights'
  | 'journal'
  | 'gmail'
  | 'stocks'
  | 'arena'
  | 'timetable'
  | 'attendance'
  | 'internships'
  | 'reels'
  | 'home'
  | 'custom';

export interface FeatureModule {
  id: FeatureId;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Core modules are the Jarvis home surface — always on, never toggleable. */
  core?: boolean;
  /** Renders as a primary nav view in the sidebar. */
  nav: boolean;
  /** Also appears in the space-constrained mobile bottom nav. */
  mobile?: boolean;
  /**
   * One-word name for the mobile bar, which shows the label of the active
   * module only — eight unlabelled glyphs is a memory test, and there is no
   * width for "Strategic Command" beside seven other icons. Falls back to
   * `label` when a module's name is already short enough.
   */
  short?: string;
  /**
   * Only JasMehr's account sees it (nav, settings, setup, landing). Used for
   * pages built around data only Muse writes for him.
   */
  ownerOnly?: boolean;
  /** Enabled for new users before they customise anything. */
  defaultEnabled: boolean;
  /**
   * 'active'     — built and shippable; obeys the user's enable/disable toggle.
   * 'coming-soon'— registered so the framework is pre-wired, but not yet built;
   *                shown locked in Settings and never rendered anywhere.
   */
  status: 'active' | 'coming-soon';
}

export const FEATURES: FeatureModule[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: "Jarvis's home surface — the day at a glance.",
    icon: LayoutDashboard,
    core: true,
    nav: true,
    mobile: true,
    short: 'Home',
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'arena',
    label: 'Arena',
    description: 'Shared habit board — rooms, puzzles, and a live leaderboard.',
    icon: Puzzle,
    nav: true,
    mobile: true,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'physio',
    label: 'AI Physio',
    description: 'Recovery, mobility, and posture guidance.',
    icon: Activity,
    nav: true,
    mobile: true,
    short: 'Physio',
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'business',
    label: 'Strategic Command',
    description: 'Offer, pipeline, and outreach workspace.',
    icon: Lightbulb,
    nav: true,
    mobile: true,
    short: 'Strategy',
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'vision',
    label: 'Vision Board',
    description: 'Visual goals and aspirations.',
    icon: Eye,
    nav: true,
    mobile: true,
    short: 'Vision',
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'buy_list',
    label: 'Purchases',
    description: 'Things to buy and acquisition tasks.',
    icon: ShoppingCart,
    nav: true,
    mobile: true,
    short: 'Buy',
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'planning',
    label: 'AI Daily Planning',
    description: 'Jarvis proposes a schedule you approve before anything syncs to Google Calendar.',
    icon: CalendarClock,
    nav: false,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'insights',
    label: 'Proactive Insights',
    description: 'Timely toast + voice nudges during your active hours.',
    icon: Sparkles,
    nav: false,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'journal',
    label: 'Journal',
    description: 'Text or voice journaling that syncs to your Obsidian vault.',
    icon: NotebookPen,
    nav: true,
    // Eight mobile modules, not seven: the bar splits its icons either side of
    // the raised Settings disc, and an odd count leaves one side heavier and
    // the disc off centre. Journal was already nav-visible but unreachable on
    // a phone, so promoting it squares the bar and adds a surface at once.
    mobile: true,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'gmail',
    label: 'Gmail',
    description: 'Inbox summaries, urgent flags, and reply drafts — it never sends for you.',
    icon: Mail,
    nav: false,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'stocks',
    label: 'Stocks & Finance',
    description: 'Live portfolio & watchlist (Indian + international), budgeting, net worth.',
    icon: LineChart,
    nav: true,
    mobile: true,
    short: 'Stocks',
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'timetable',
    label: 'Timetable',
    description: 'Weekly class schedule — Jarvis texts you 5 minutes before each lesson.',
    icon: CalendarDays,
    nav: true,
    // Not in the mobile bar: it's already at 8 items split evenly either side
    // of the Settings disc (see the Journal entry above) — reachable via the
    // sidebar/desktop nav and from Settings → Connections instead.
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    description: 'Mark each timetable lesson attended or missed, track per-subject percentage.',
    icon: CalendarCheck,
    nav: true,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'internships',
    label: 'Internships',
    description: 'The internship hunt Muse runs: review, queue for applying, track replies.',
    icon: Briefcase,
    nav: true,
    // In the mobile bar because it's used mostly from a phone. That makes the
    // bar nine wide (five left of the Settings disc, four right); the halves
    // are still equal width, so the disc stays centred. Hide any module from
    // Settings → navigation to bring it back to eight.
    mobile: true,
    short: 'Jobs',
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'reels',
    label: 'Reels Library',
    description: 'Every reel you sent Muse, reviewed and sorted into buckets.',
    icon: Film,
    nav: true,
    // In the phone bar (now ten wide) since the phone is where reels get
    // looked at; other accounts never see it, so their bar is unchanged.
    mobile: true,
    short: 'Reels',
    ownerOnly: true,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'home',
    label: 'Home',
    description: 'The Jarvis on your laptop: ask him things, CCTV with a live view, lights, mics.',
    icon: House,
    nav: true,
    ownerOnly: true,
    defaultEnabled: true,
    status: 'active',
  },
  {
    id: 'custom',
    label: 'My Modules',
    description: 'Custom trackers, counters, lists, and charts — built by you or by Jarvis on request.',
    icon: Blocks,
    nav: true,
    defaultEnabled: true,
    status: 'active',
  },
];

/** JasMehr's account, the one Muse writes to (same UID as bridge-routes.ts). */
export const OWNER_UID = 'dBZTvCHfyiPHFLjHxv2ckf37iOr2';

/** Whether this signed-in account may see a module at all. */
export const visibleTo = (f: FeatureModule, uid: string | null | undefined): boolean => !f.ownerOnly || uid === OWNER_UID;

export const FEATURE_MAP: Record<FeatureId, FeatureModule> = FEATURES.reduce(
  (acc, f) => {
    acc[f.id] = f;
    return acc;
  },
  {} as Record<FeatureId, FeatureModule>,
);

/**
 * Whether a module is active for this user right now.
 *
 * Core modules are always on. Coming-soon modules are always off (not built).
 * Everything else honours the user's stored preference, falling back to the
 * module's default when they haven't chosen.
 */
export function isFeatureEnabled(state: Pick<OSState, 'features'> | null, id: FeatureId): boolean {
  const mod = FEATURE_MAP[id];
  if (!mod) return false;
  if (mod.core) return true;
  if (mod.status !== 'active') return false;
  return state?.features?.[id] ?? mod.defaultEnabled;
}
