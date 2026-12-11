/**
 * Reels Library: every Instagram reel JasMehr sent Muse for review, so he
 * never has to open Instagram to find one again.
 *
 * Three levels: a home of division tiles (one per bucket, plus All, Top rated
 * and BS) -> a division split into Muse's subcategories -> one reel, playing
 * in a side pane (stacked video-first on a phone) with its review under it.
 * Search and tags always work across every division.
 *
 * Swipe a card left to keep it, right to discard it (archived, Undo bar),
 * the same as Swipe Review; in Archived, left restores and right deletes for
 * good (asks first). The opened reel has Archive and Remove as buttons for
 * desktop. Archived reels leave every count and view and collect under Archived.
 *
 * Muse writes the reviews; this page reads them live and may only flip
 * `archived` or delete a reel. It is owner-only:
 * the module is hidden from every other account (registry `ownerOnly`) and the
 * rules only let a user read their own `reels`, which only Muse fills.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Flag,
  Layers,
  Zap,
  RotateCcw,
  Link2,
  Loader2,
  Search,
  Tag,
  Trash2,
  Undo2,
  VideoOff,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  createCategory,
  deleteCategory,
  deleteReel,
  ensurePurpose,
  renameCategory,
  requestReeval,
  cancelImplementTask,
  sendImplementTask,
  subscribeImplemented,
  type ImplementState,
  setCategorySide,
  setDivisionSide,
  setReelArchived,
  setReelsInCategory,
  setKept,
  subscribeCategories,
  subscribeDivisionSides,
  subscribeKept,
  subscribeReels,
} from './reelsClient';
import { CategorySheet, ManageCategories, SIDE_LABEL, SideBadge, SideSwitch } from './ReelCategories';
import { SwipeReview, type SwipeRun } from './SwipeReview';
import {
  TABS,
  countTabs,
  divisions,
  embedUrl,
  CLAUDE_PURPOSES,
  categoryIndex,
  claudeLane,
  verdictGroups,
  implementTask,
  isPurposeId,
  isClaudeFirst,
  reevalQueue,
  divisionSide,
  groupBy,
  headlineOf,
  inSide,
  inTab,
  sortCategories,
  type SideFilter,
  matchesSearch,
  safeLink,
  scoreTone,
  sortReels,
  swipeDecks,
  topTags,
  type ReelGroup,
  type ScoreTone,
  type SortMode,
  type TabId,
} from './logic';
import type { ClaimStatus, DivisionSides, LifeSide, Reel, ReelBucket, ReelCategory, ReelLink, Side } from './types';

export default function ReelsHub() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const [items, setItems] = useState<Reel[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    setLoadError(null);
    return subscribeReels(
      uid,
      (next) => {
        setItems(next);
        setLoadError(null);
      },
      setLoadError,
    );
  }, [uid]);

  const [cats, setCats] = useState<ReelCategory[] | null>(null);
  const [sides, setSides] = useState<DivisionSides>({});
  const [implementedMap, setImplementedMap] = useState<Map<string, ImplementState>>(NO_IMPLEMENTED);
  useEffect(() => (uid ? subscribeImplemented(uid, setImplementedMap) : undefined), [uid]);
  const [kept, setKeptIds] = useState<Set<string>>(NO_KEPT);
  useEffect(() => (uid ? subscribeKept(uid, setKeptIds) : undefined), [uid]);
  useEffect(() => {
    if (!uid) return;
    const offCats = subscribeCategories(uid, setCats, () => undefined);
    const offSides = subscribeDivisionSides(uid, setSides);
    return () => {
      offCats();
      offSides();
    };
  }, [uid]);

  const noUser = () => Promise.reject(new Error('Not signed in.'));
  const catApi: CategoryApi = {
    create: (name, side, reelIds) => (uid ? createCategory(uid, name, side, reelIds) : noUser()),
    setSide: (id, side) => (uid ? setCategorySide(uid, id, side) : noUser()),
    rename: (id, name) => (uid ? renameCategory(uid, id, name) : noUser()),
    remove: (id) => (uid ? deleteCategory(uid, id) : noUser()),
    setReels: (id, reelIds, on) => (uid ? setReelsInCategory(uid, id, reelIds, on) : noUser()),
    setDivisionSide: (bucket, side) => (uid ? setDivisionSide(uid, bucket, side) : noUser()),
    ensurePurpose: (id, name, side) => (uid ? ensurePurpose(uid, id, name, side) : noUser()),
  };
  return (
    <ReelsView
      items={items}
      loadError={loadError}
      setArchived={(id, archived) => (uid ? setReelArchived(uid, id, archived) : noUser())}
      remove={(id) => (uid ? deleteReel(uid, id) : noUser())}
      reeval={(id) => (uid ? requestReeval(uid, id) : noUser())}
      implement={(r) => (uid ? sendImplementTask(uid, r.id, implementTask(r)) : noUser())}
      cancelImplement={(taskId) => (uid ? cancelImplementTask(uid, taskId) : noUser())}
      implementedMap={implementedMap}
      kept={kept}
      setKept={(ids, on) => (uid ? setKept(uid, ids, on) : noUser())}
      cats={cats ?? []}
      catsReady={cats !== null}
      divisionSides={sides}
      catApi={catApi}
    />
  );
}

/** The category writes the page can make (all on JasMehr's own reelCats / reelPrefs). */
export interface CategoryApi {
  create: (name: string, side: Side, reelIds?: string[]) => Promise<string>;
  setSide: (id: string, side: Side) => Promise<void>;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  setReels: (id: string, reelIds: string[], on: boolean) => Promise<void>;
  setDivisionSide: (bucket: ReelBucket, side: LifeSide) => Promise<void>;
  ensurePurpose: (id: string, name: string, side: Side) => Promise<void>;
}

type ViewId = TabId | 'home' | 'archived' | 'reeval' | 'implemented' | 'claude-unsorted' | `cat:${string}`;

const NO_IMPLEMENTED = new Map<string, ImplementState>();
const NO_KEPT: Set<string> = new Set();

const SIDE_KEY = 'ascend_reels_side';
const readSide = (): SideFilter => {
  try {
    const v = localStorage.getItem(SIDE_KEY);
    return v === 'work' || v === 'personal' || v === 'claude' ? v : 'all';
  } catch {
    return 'all';
  }
};

/** How far a card has to travel before letting go archives or deletes it. */
const SWIPE_PX = 90;
const UNDO_MS = 6000;

const SCORE_STYLE: Record<ScoreTone, string> = {
  high: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  mid: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  low: 'bg-red-500/15 text-red-300 border-red-400/35',
  none: 'bg-white/[0.06] text-white/45 border-white/12',
};

const CLAIM_STYLE: Record<ClaimStatus, string> = {
  confirmed: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  disputed: 'border-red-400/40 bg-red-500/15 text-red-300',
  unverified: 'border-white/15 bg-white/[0.06] text-white/60',
};

const formatShared = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';

const tabLabel = (id: TabId) => TABS.find((t) => t.id === id)?.label ?? id;


/** Display side: home tiles, division sections, the reel pane. Knows nothing about Firestore. */
export function ReelsView({
  items,
  loadError,
  setArchived,
  remove,
  reeval,
  implement,
  cancelImplement,
  implementedMap = NO_IMPLEMENTED,
  kept = NO_KEPT,
  setKept: writeKept,
  cats = [],
  catsReady = false,
  divisionSides = {},
  catApi,
}: {
  items: Reel[] | null;
  loadError: string | null;
  setArchived: (id: string, archived: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** "Not BS — re-evaluate". */
  reeval?: (id: string) => Promise<void>;
  /** "Implement": asks Muse to do what the reel shows. Resolves to the task's id. */
  implement?: (r: Reel) => Promise<string>;
  /** Undo for Implement: takes the task back out of Muse's inbox. */
  cancelImplement?: (taskId: string) => Promise<void>;
  /** Reels already sent with Implement (from Muse's inbox). */
  implementedMap?: Map<string, ImplementState>;
  /** Reels swiped left (kept); they leave Swipe Review's decks. */
  kept?: Set<string>;
  setKept?: (ids: string[], on: boolean) => Promise<void>;
  cats?: ReelCategory[];
  /** True once the categories listener has answered (so missing means missing). */
  catsReady?: boolean;
  divisionSides?: DivisionSides;
  catApi?: CategoryApi;
}) {
  const toast = useToast();
  const [view, setView] = useState<ViewId>('home');
  const [undo, setUndo] = useState<{ label: string; strong: string; revert: () => Promise<void> } | null>(null);
  const [side, setSideState] = useState<SideFilter>(readSide);
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [showManage, setShowManage] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Reel | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortMode>('score');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  // His categories per reel, and whether a reel is Work, Personal or both.
  const catIdx = useMemo(() => categoryIndex(cats), [cats]);
  const catsOf = (id: string) => catIdx.get(id) ?? [];
  const showsOn = (r: Reel, s: SideFilter) => inSide(r, s, catIdx.get(r.id) ?? [], divisionSides);
  // Archived reels drop out of every count and view except Archived; the
  // Work / Personal switch scopes everything, Archived included.
  // Sent with Implement: these leave every list and live in the Implemented tab.
  const [pendingImpl, setPendingImpl] = useState<Set<string>>(() => new Set());
  const implementedIds = useMemo(() => new Set([...implementedMap.keys(), ...pendingImpl]), [implementedMap, pendingImpl]);
  const implementedList = useMemo(() => (items ?? []).filter((r) => !r.archived && implementedIds.has(r.id)), [items, implementedIds]);
  const live = useMemo(() => (items ?? []).filter((r) => !r.archived && !implementedIds.has(r.id)), [items, implementedIds]);
  const sideCounts = useMemo(
    () => ({
      all: live.filter((r) => showsOn(r, 'all')).length,
      work: live.filter((r) => showsOn(r, 'work')).length,
      personal: live.filter((r) => showsOn(r, 'personal')).length,
      claude: live.filter((r) => showsOn(r, 'claude')).length,
    }),
    [live, catIdx, divisionSides],
  );
  const all = useMemo(() => live.filter((r) => showsOn(r, side)), [live, side, catIdx, divisionSides]);
  const archivedList = useMemo(
    () => sortReels((items ?? []).filter((r) => r.archived && showsOn(r, side)), 'newest'),
    [items, side, catIdx, divisionSides],
  );
  const inArchive = view === 'archived';
  const viewCat = view.startsWith('cat:') ? (cats.find((c) => c.id === view.slice(4)) ?? null) : null;
  // The Claude lane's sections (tiles on the Claude home), Unsorted last.
  const lane = useMemo(() => (side === 'claude' ? claudeLane(all, cats, sort) : []), [side, all, cats, sort]);
  // Reels Muse is re-checking (global, whatever the switch says).
  const reevalList = useMemo(() => reevalQueue(live), [live]);

  // First visit to the Claude lane with no sections at all: make the built-in
  // ones. If any exist, a missing one was deleted on purpose and stays gone.
  const madePurposes = useRef(false);
  useEffect(() => {
    if (side !== 'claude' || !catsReady || !catApi || madePurposes.current) return;
    madePurposes.current = true;
    const have = new Set(cats.map((c) => c.id));
    if (CLAUDE_PURPOSES.some((p) => have.has(p.id))) return;
    Promise.all(CLAUDE_PURPOSES.map((p) => catApi.ensurePurpose(p.id, p.name, p.side))).catch(fail('set up the Claude sections'));
  });
  const countIn = (pool: Reel[]) => {
    const ids = new Set(pool.map((r) => r.id));
    return new Map(cats.map((c) => [c.id, c.reelIds.filter((id) => ids.has(id)).length]));
  };
  const catCounts = useMemo(() => countIn(all), [cats, all]);
  const liveCatCounts = useMemo(() => countIn(live), [cats, live]);
  const setSide = (v: SideFilter) => {
    setSideState(v);
    setSelectedId(null);
    try {
      localStorage.setItem(SIDE_KEY, v);
    } catch {
      /* private mode: just not remembered */
    }
  };
  // Looked up by id on every render, so a live update keeps the same reel
  // open; one archived or restored out of the current view closes.
  const selected = selectedId
    ? // Archived, Implemented and Re-evaluation lists reach beyond the switch's scope, so look there first.
      ((inArchive ? archivedList : view === 'implemented' ? implementedList : view === 'reeval' ? reevalList : all).find((r) => r.id === selectedId) ??
      null)
    : null;
  const counts = useMemo(() => countTabs(all), [all]);
  const divs = useMemo(() => divisions(all), [all]);
  const tags = useMemo(() => topTags(all), [all]);
  const querying = tag !== null || search.trim() !== '';

  // What the list column shows, as headed groups (a single unnamed group for flat lists).
  const groups: ReelGroup[] = useMemo(() => {
    if (querying) {
      // Search text still finds Claude-first reels from any lane; a tag alone stays in the lane.
      const pool = search.trim() && side !== 'claude' ? [...all, ...live.filter((r) => isClaudeFirst(r))] : all;
      const hits = pool.filter((r) => (!tag || r.tags.includes(tag)) && matchesSearch(r, search));
      return groupBy(hits, (r) => r.bucket ?? '', sort);
    }
    if (view === 'home') return [];
    // Grouped by Muse's subcategory, so a whole group can be filed with "Put in…".
    if (view === 'claude-unsorted') return groupBy(lane[lane.length - 1]?.reels ?? [], (r) => r.subcat || r.bucket || '', sort);
    if (view === 'archived') return [{ name: '', reels: archivedList }];
    if (view === 'reeval') return [{ name: '', reels: reevalList }];
    if (view === 'implemented') {
      const byNewest = (list: Reel[]) => [...list].sort((a, b) => (implementedMap.get(b.id)?.at ?? '9').localeCompare(implementedMap.get(a.id)?.at ?? '9'));
      return [
        { id: 'impl-wait', name: 'Waiting for Muse', reels: byNewest(implementedList.filter((r) => !implementedMap.get(r.id)?.done)) },
        { id: 'impl-done', name: 'Done', reels: byNewest(implementedList.filter((r) => implementedMap.get(r.id)?.done)) },
      ].filter((g) => g.reels.length > 0);
    }
    if (view.startsWith('cat:')) {
      if (!viewCat) return [];
      const ids = new Set(viewCat.reelIds);
      return verdictGroups(all.filter((r) => ids.has(r.id)), sort);
    }
    if (view === 'all') return groupBy(all, (r) => r.bucket ?? '', sort);
    const tab = view as TabId;
    const list = all.filter((r) => inTab(r, tab));
    if (tab === 'top' || tab === 'bs') return [{ name: '', reels: sortReels(list, sort) }];
    return groupBy(list, (r) => r.subcat, sort);
  }, [all, live, archivedList, reevalList, lane, cats, side, querying, tag, search, view, viewCat, sort]);
  const resultCount = groups.reduce((n, g) => n + g.reels.length, 0);
  // The list in reading order, for ← / → and for "next reel" after a removal.
  // A reel in two Claude sections is listed twice but stepped through once.
  const flat = useMemo(() => [...new Map(groups.flatMap((g) => g.reels).map((r) => [r.id, r])).values()], [groups]);
  const index = selected ? flat.findIndex((r) => r.id === selected.id) : -1;

  // Swipe Review: opens on the picker of decks, or straight into a list's reels.
  // A deck's ids are frozen when it starts; the swipe screen maps them to the
  // live reels, so discarded (archived) ones drop out.
  const [swipe, setSwipe] = useState<{ initial: SwipeRun | null } | null>(null);
  const byId = useMemo(() => new Map((items ?? []).map((r) => [r.id, r])), [items]);
  // From All: every reel, Claude & Coding included (the All tiles leave those to the Claude lane).
  const decks = useMemo(() => swipeDecks(side === 'all' ? live : all, kept), [side, live, all, kept]);
  const endingDeck = decks.types.find((d) => d.id === 'ending');
  const step = (by: -1 | 1) => {
    const next = index >= 0 ? flat[index + by] : undefined;
    if (next) setSelectedId(next.id);
  };
  /** Leaving a reel (archived, restored, deleted) opens the next one in the list. */
  const moveOff = (r: Reel) => {
    if (selectedId !== r.id) return;
    const i = flat.findIndex((x) => x.id === r.id);
    setSelectedId((flat[i + 1] ?? flat[i - 1])?.id ?? null);
  };

  // Each opened reel starts at the top, so the verdict pane is in view.
  useEffect(() => {
    if (selectedId) topRef.current?.scrollIntoView({ block: 'start' });
  }, [selectedId]);

  // The undo bar lives a few seconds after each archive.
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(t);
  }, [undo]);

  const fail = (what: string) => (err: unknown) =>
    toast.show({ kind: 'warning', title: `Couldn't ${what}`, message: (err as Error).message || 'Try again in a moment.' });

  const archive = (r: Reel, label = 'Archived') => {
    moveOff(r);
    setUndo({ label, strong: r.title, revert: () => setArchived(r.id, false) });
    setArchived(r.id, true).catch((err) => {
      setUndo(null);
      fail('archive')(err);
    });
  };
  /** Swipe left: kept. It stays in the library and leaves Swipe Review's decks. */
  const keep = (r: Reel) => {
    // Already kept: nothing to write, and no Undo that would un-keep it.
    if (!writeKept || kept.has(r.id)) return;
    setUndo({ label: 'Kept', strong: r.title, revert: () => writeKept([r.id], false) });
    writeKept([r.id], true).catch((err) => {
      setUndo(null);
      fail('keep it')(err);
    });
  };
  /** Swipe right: discarded, which is archived (Undo, or restore from Archived). */
  const discard = (r: Reel) => archive(r, 'Discarded');
  const restore = (r: Reel) => {
    moveOff(r);
    setArchived(r.id, false).catch(fail('restore'));
  };
  // Implement (or swipe up): the reel moves to the Implemented tab, the next
  // one opens, and Undo takes the task back out of Muse's inbox.
  const doImplement = (r: Reel) => {
    if (!implement || implementedIds.has(r.id)) return;
    moveOff(r);
    setPendingImpl((prev) => new Set(prev).add(r.id));
    const unpend = () =>
      setPendingImpl((prev) => {
        const next = new Set(prev);
        next.delete(r.id);
        return next;
      });
    implement(r).then(
      (taskId) => {
        if (!cancelImplement) {
          toast.show({ kind: 'info', title: 'Sent to Muse', message: `"${r.title}" moved to Implemented. Muse will report back.` });
          return;
        }
        setUndo({ label: 'Sent to Muse:', strong: r.title, revert: () => cancelImplement(taskId).then(unpend) });
      },
      (err) => {
        unpend();
        fail('send it to Muse')(err);
      },
    );
  };

  const notBS = (r: Reel) => {
    if (!reeval) return;
    reeval(r.id).then(
      () => toast.show({ kind: 'info', title: 'Sent back to Muse', message: `"${r.title}" is un-flagged and queued for a fresh review.` }),
      fail('send it for re-evaluation'),
    );
  };

  const undoLast = () => {
    if (!undo) return;
    const u = undo;
    setUndo(null);
    u.revert().catch(fail('undo'));
  };

  // --- his categories ---
  const quickAdd = (name: string, s: Side) =>
    catApi
      ?.create(name, s)
      .then(() => toast.show({ kind: 'info', title: `Made "${name}"`, message: 'Open a reel and tap 🏷, or use "Put all in…" on any list.' }))
      .catch(fail('make the category'));
  /** Puts every reel in the current list into a category; Undo takes back only the ones it added. */
  const putAllIn = (catId: string, reels: Reel[] = flat) => {
    if (catId === '__new') return setShowManage(true);
    const cat = cats.find((c) => c.id === catId);
    if (!cat || !catApi) return;
    const already = new Set(cat.reelIds);
    const added = reels.map((r) => r.id).filter((id) => !already.has(id));
    if (added.length === 0) {
      toast.show({ kind: 'info', title: 'Already there', message: `All ${reels.length} are in ${cat.name}.` });
      return;
    }
    setUndo({ label: `Put ${added.length} in`, strong: cat.name, revert: () => catApi.setReels(cat.id, added, false) });
    catApi.setReels(cat.id, added, true).catch((err) => {
      setUndo(null);
      fail('add to the category')(err);
    });
  };
  const confirmRemove = () => {
    const r = confirmDelete;
    setConfirmDelete(null);
    if (!r) return;
    moveOff(r);
    remove(r.id).then(
      () => toast.show({ kind: 'info', title: 'Deleted', message: r.title }),
      fail('delete'),
    );
  };

  const open = (next: ViewId) => {
    setView(next);
    setTag(null);
    setSearch('');
    setSelectedId(null);
  };
  // Where the open reel can be re-sorted: Claude sections for a Claude reel, his own categories otherwise.
  const sortChoices = !selected
    ? []
    : inSide(selected, 'claude', catsOf(selected.id), divisionSides)
      ? CLAUDE_PURPOSES.map((p) => cats.find((c) => c.id === p.id)).filter((c): c is ReelCategory => !!c)
      : sortCategories(cats.filter((c) => !isPurposeId(c.id)));

  /** Opens a reel; a Claude-first one found from another lane opens in the Claude lane. */
  const openReel = (r: Reel) => {
    if (side !== 'claude' && isClaudeFirst(r) && view !== 'reeval' && !inArchive) {
      setSideState('claude');
      try {
        localStorage.setItem(SIDE_KEY, 'claude');
      } catch {
        /* not remembered */
      }
      setView('home');
      setSearch('');
      setTag(null);
    }
    setSelectedId(r.id);
  };
  const pickTag = (t: string) => {
    setTag((cur) => (cur === t ? null : t));
    setSelectedId(null);
  };

  const heading = querying
    ? 'Results'
    : view === 'home'
      ? null
      : view === 'archived'
        ? 'Archived'
        : view === 'claude-unsorted'
          ? 'Claude › Unsorted'
          : view === 'reeval'
          ? 'Re-evaluation requested'
          : view === 'implemented'
            ? 'Implemented'
          : view.startsWith('cat:')
          ? (viewCat?.name ?? 'Category')
          : tabLabel(view as TabId);

  // Desktop keys while a reel is open: ← → move, Backspace/Delete remove (asks), A archive, Esc back.
  useEffect(() => {
    if (!selected || confirmDelete || sheetFor || showManage || swipe) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Backspace' || e.key === 'Delete') setConfirmDelete(selected);
      else if (e.key === 'a' || e.key === 'A') (selected.archived ? restore : archive)(selected);
      else if (e.key === 'c' || e.key === 'C') setSheetFor(selected.id);
      else if (e.key === 'i' || e.key === 'I') doImplement(selected);
      else if (e.key === 'Escape') setSelectedId(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div ref={topRef} className="mx-auto flex w-full max-w-6xl scroll-mt-4 gap-5 pb-8">
      {/* The list, or (while a reel is open) the decision view in its place. */}
      <div className={`min-w-0 flex-1 flex-col gap-4 ${selected ? 'hidden' : 'flex'}`}>
        {/* The app header names the page; inside a group, this is the way back out. */}
        {heading && (
          <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white">
            <button
              onClick={() => open('home')}
              className="flex min-h-10 cursor-pointer items-center gap-2 text-white/50 hover:text-white"
              aria-label="Back to all divisions"
            >
              <ArrowLeft size={16} /> Reels
            </button>
            <ChevronRight size={14} className="text-white/30" />
            <span className="min-w-0 truncate">{heading}</span>
          </h2>
        )}

        <div className="flex items-center gap-2">
          <label className="relative block min-w-0 flex-1">
            <span className="sr-only">Search reels</span>
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedId(null);
              }}
              placeholder="Search all reels: title, author, tags, verdict"
              className="w-full rounded-2xl border border-white/10 bg-white/[0.04] py-2.5 pl-9 pr-3 text-[14px] text-white placeholder:text-white/30 outline-none focus:border-brand-400/50"
            />
          </label>
          {(view !== 'home' || querying) && (
            <label className="relative shrink-0">
              <span className="sr-only">Sort</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortMode)}
                className="cursor-pointer appearance-none rounded-full border border-white/10 bg-white/[0.04] py-2.5 pl-3 pr-7 text-[13px] font-semibold text-white/75 outline-none focus:border-brand-400/50"
              >
                <option value="score">By score</option>
                <option value="newest">Newest</option>
              </select>
              <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40" />
            </label>
          )}
        </div>

        <SideSwitch value={side} onChange={setSide} counts={sideCounts} />

        {items && items.length > 0 && (view !== 'home' || querying ? flat.length > 0 : all.length > 0) && (
          <button
            onClick={() =>
              setSwipe({ initial: view === 'home' && !querying ? null : { title: heading ?? 'This list', ids: flat.map((r) => r.id) } })
            }
            className="flex w-fit cursor-pointer items-center gap-2 rounded-full border border-brand-400/40 bg-brand-500/15 px-4 py-2 text-[13px] font-bold text-brand-300 hover:bg-brand-500/25"
          >
            <Layers size={15} /> {view === 'home' && !querying ? 'Swipe review' : `Swipe these ${flat.length}`}
          </button>
        )}

        {(view !== 'home' || querying) && !inArchive && flat.length > 0 && catApi && (
          <label className="relative w-fit">
            <span className="sr-only">Put every reel in this list into a category</span>
            <select
              value=""
              onChange={(e) => putAllIn(e.target.value, flat)}
              className="cursor-pointer appearance-none rounded-full border border-white/10 bg-white/[0.04] py-2 pl-3 pr-8 text-[13px] font-semibold text-white/75 outline-none focus:border-brand-400/50"
            >
              <option value="">🏷 Put all {flat.length} in…</option>
              {sortCategories(cats).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({SIDE_LABEL[c.side]})
                </option>
              ))}
              <option value="__new">+ New category…</option>
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/40" />
          </label>
        )}

        {tag && (
          <div className="flex items-center gap-2 text-[13px] text-white/55">
            Tag across all divisions:
            <button
              onClick={() => setTag(null)}
              className="flex cursor-pointer items-center gap-1 rounded-full border border-brand-400/45 bg-brand-500/20 px-2.5 py-1 font-semibold text-brand-300"
            >
              #{tag} <X size={12} />
            </button>
          </div>
        )}

        {view === 'home' && !querying && reevalList.length > 0 && (
          <button
            onClick={() => open('reeval')}
            className="flex w-full cursor-pointer items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/[0.08] px-3 py-2 text-left text-[13px] font-bold text-amber-100 hover:bg-amber-500/15"
          >
            <RotateCcw size={14} className="shrink-0" /> Re-evaluation requested: {reevalList.length}
            <span className="ml-auto text-[12px] font-semibold text-amber-200/70">Muse is re-checking</span>
            <ChevronRight size={14} className="shrink-0 text-amber-200/70" />
          </button>
        )}
        {view === 'home' && !querying && side === 'claude' && items && items.length > 0 && (
          <div className="flex items-center gap-3 px-1">
            <p className="font-mono text-[12px] font-bold uppercase tracking-widest text-orange-300/80">Claude · by what it's for</p>
            <span className="flex-1" />
            <button onClick={() => open('archived')} className="cursor-pointer text-[13px] font-semibold text-white/50 hover:text-white">
              Archived {archivedList.length}
            </button>
            <button onClick={() => open('implemented')} className="cursor-pointer text-[13px] font-semibold text-white/50 hover:text-white">
              Implemented {implementedList.length}
            </button>
            <button onClick={() => setShowManage(true)} className="cursor-pointer text-[13px] font-semibold text-brand-300 hover:underline">
              Edit sections
            </button>
          </div>
        )}

        {loadError ? (
          <Message icon={<AlertTriangle size={16} className="text-amber-400" />}>Couldn't load reels: {loadError}</Message>
        ) : items === null ? (
          <Message icon={<Loader2 size={16} className="animate-spin text-white/40" />}>Loading reels…</Message>
        ) : items.length === 0 ? (
          <Message>No reels on this account yet. Muse writes them here after each review.</Message>
        ) : !querying && view === 'home' && side === 'claude' ? (
          // Claude home: one big tile per section, tap to open it.
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <TotalTile count={all.length} archived={archivedList.length} implemented={implementedList.length} onClick={() => open('all')} />
            {lane.map((g) => {
              const unsortedTile = g.id === 'unsorted';
              return (
                <button
                  key={g.id}
                  onClick={() => open(unsortedTile ? 'claude-unsorted' : `cat:${g.id}`)}
                  className={`flex min-h-[7.5rem] cursor-pointer flex-col justify-between gap-2 rounded-2xl border p-4 text-left transition-colors sm:min-h-[9rem] ${
                    unsortedTile
                      ? 'border-dashed border-white/25 bg-white/[0.02] hover:border-white/40'
                      : 'border-orange-400/25 bg-orange-500/[0.06] hover:border-orange-400/45 hover:bg-orange-500/[0.1]'
                  }`}
                >
                  <span className="text-[15px] font-bold leading-snug text-white">{unsortedTile ? 'Unsorted' : g.name}</span>
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold leading-none text-white">{g.reels.length}</span>
                    <span className="text-[12.5px] font-semibold text-white/45">{unsortedTile ? 'waiting for Muse' : g.reels.length === 1 ? 'reel' : 'reels'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : !querying && view === 'home' ? (
          <>
            {/* Light chips, not four big number tiles: the counts are a way in, not the point. */}
            <div className="flex flex-wrap gap-2">
              <SpecialTile label="All" count={counts.all} onClick={() => open('all')} />
              <SpecialTile label="⭐ Top rated" count={counts.top} onClick={() => open('top')} />
              <SpecialTile label="🚩 BS" count={counts.bs} danger onClick={() => open('bs')} />
              <SpecialTile label="⚡ Implemented" count={implementedList.length} onClick={() => open('implemented')} />
              {endingDeck && endingDeck.reels.length > 0 && (
                <SpecialTile
                  label="⏰ Ending soon"
                  count={endingDeck.reels.length}
                  danger
                  onClick={() => setSwipe({ initial: { title: endingDeck.label, ids: endingDeck.reels.map((r) => r.id) } })}
                />
              )}
            </div>
            {catApi && (
              <div className="-mb-1 flex justify-end px-1">
                <button onClick={() => setShowManage(true)} className="cursor-pointer text-[13px] font-semibold text-brand-300 hover:underline">
                  Manage categories
                </button>
              </div>
            )}
            {/* One grid: Muse's divisions, then his own categories, same clean tile (name, then the count).
                Claude & Coding and the Claude sections live only in the Claude lane. */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <TotalTile count={counts.all} archived={archivedList.length} implemented={implementedList.length} onClick={() => open('all')} />
              {divs.filter((d) => !isClaudeFirst(d) && (side === 'all' || d.count > 0)).map((d) => {
                const dSide = divisionSide(d.bucket, divisionSides);
                return (
                  <button key={d.bucket} onClick={() => open(d.bucket)} className="flex min-h-[7.5rem] cursor-pointer flex-col justify-between gap-2 rounded-2xl border p-4 text-left transition-colors sm:min-h-[9rem] border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]">
                    <span className="text-[15px] font-bold leading-snug text-white">{d.bucket}</span>
                    <span className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold leading-none text-white">{d.count}</span>
                      <span className="text-[12.5px] font-semibold text-white/45">{d.count === 1 ? 'reel' : 'reels'}</span>
                      <span className={`ml-auto text-[11px] font-bold uppercase tracking-wide ${dSide === 'work' ? 'text-brand-300/70' : 'text-violet-300/70'}`}>
                        {SIDE_LABEL[dSide]}
                      </span>
                    </span>
                  </button>
                );
              })}
              {catApi &&
                sortCategories(cats)
                  .filter((c) => !isPurposeId(c.id) && (side === 'all' || c.side === side))
                  .map((c) => {
                    const isClaudeCat = /^claude$/i.test(c.name.trim());
                    const n = isClaudeCat ? sideCounts.claude : (catCounts.get(c.id) ?? 0);
                    return (
                      <button
                        key={c.id}
                        onClick={() => (isClaudeCat ? setSide('claude') : open(`cat:${c.id}`))}
                        className="flex min-h-[7.5rem] cursor-pointer flex-col justify-between gap-2 rounded-2xl border p-4 text-left transition-colors sm:min-h-[9rem] border-white/15 bg-white/[0.05] hover:border-white/30 hover:bg-white/[0.08]"
                      >
                        <span className="flex items-start gap-1.5 text-[15px] font-bold leading-snug text-white">
                          <Tag size={14} className="mt-1 shrink-0 text-white/45" /> {c.name}
                        </span>
                        <span className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-extrabold leading-none text-white">{n}</span>
                          <span className="text-[12.5px] font-semibold text-white/45">{isClaudeCat ? 'in the Claude lane' : n === 1 ? 'reel' : 'reels'}</span>
                          <span className={`ml-auto text-[11px] font-bold uppercase tracking-wide ${c.side === 'work' ? 'text-brand-300/70' : c.side === 'personal' ? 'text-violet-300/70' : 'text-orange-300/70'}`}>
                            {SIDE_LABEL[c.side]}
                          </span>
                        </span>
                      </button>
                    );
                  })}
              {catApi && (
                <button
                  onClick={() => setShowManage(true)}
                  className="flex min-h-[7.5rem] cursor-pointer flex-col justify-between gap-2 rounded-2xl border p-4 text-left transition-colors sm:min-h-[9rem] items-start border-dashed border-white/20 bg-transparent text-white/60 hover:border-white/35 hover:text-white"
                >
                  <span className="text-[15px] font-bold leading-snug">+ New category</span>
                  <span className="text-[12.5px] font-semibold text-white/40">Your own, Work or Personal</span>
                </button>
              )}
            </div>
            {tags.length > 0 && (
              <div>
                <p className="mb-1.5 px-1 font-mono text-[12px] font-bold uppercase tracking-widest text-white/45">Tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <TagChip key={t.tag} tag={t.tag} on={false} onClick={() => pickTag(t.tag)} count={t.count} />
                  ))}
                </div>
              </div>
            )}
            <button
              onClick={() => open('archived')}
              className="flex w-fit cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] font-semibold text-white/60 hover:text-white"
            >
              <Archive size={14} /> Archived <span className="font-mono text-[12px] text-white/40">{archivedList.length}</span>
            </button>
            <p className="px-1 text-[13px] text-white/45">Everywhere in Reels: swipe left to keep, right to discard.</p>
          </>
        ) : resultCount === 0 ? (
          <Message>{inArchive && !querying ? 'Nothing archived. Swipe a reel right to discard it.' : 'Nothing here matches.'}</Message>
        ) : (
          groups.map((g) => (
            <section key={g.id ?? (g.name || 'flat')} className="flex flex-col gap-1.5">
              {g.name && (
                <h3 className="flex items-center gap-2 px-1">
                  <span className="font-mono text-[12px] font-bold uppercase tracking-widest text-white/60">{g.name}</span>
                  <span className="font-mono text-[12px] text-white/40">{g.reels.length}</span>
                  <span className="flex-1" />
                  {catApi && !inArchive && groups.length > 1 && (
                    <label className="relative shrink-0">
                      <span className="sr-only">Put the {g.reels.length} reels in {g.name} into a category</span>
                      <select
                        value=""
                        onChange={(e) => putAllIn(e.target.value, g.reels)}
                        className="cursor-pointer appearance-none rounded-full border border-white/8 bg-transparent py-1 pl-2.5 pr-6 text-[12px] font-semibold text-white/50 outline-none hover:text-white focus:border-brand-400/50"
                      >
                        <option value="">🏷 Put in…</option>
                        {sortCategories(cats).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({SIDE_LABEL[c.side]})
                          </option>
                        ))}
                        <option value="__new">+ New category…</option>
                      </select>
                      <ChevronDown size={11} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-white/35" />
                    </label>
                  )}
                </h3>
              )}
              {g.reels.length === 0 && <p className="px-1 pb-1 text-[12.5px] text-white/35">Nothing here yet.</p>}
              {g.reels.map((r) => (
                <SwipeRow
                  key={r.id}
                  // Same as Swipe Review: left keeps, right discards. Archived reels: left restores, right deletes for good.
                  left={r.archived ? { label: 'Restore', tone: 'keep' } : { label: kept.has(r.id) ? 'Kept' : 'Keep', tone: 'keep' }}
                  right={r.archived ? { label: 'Delete', tone: 'danger' } : { label: 'Discard', tone: 'danger' }}
                  onSwipeLeft={() => (r.archived ? restore(r) : keep(r))}
                  onSwipeRight={() => (r.archived ? setConfirmDelete(r) : discard(r))}
                >
                  <ReelRow reel={r} cats={catsOf(r.id)} selected={r.id === selectedId} onSelect={() => openReel(r)} activeTag={tag} onTag={pickTag} />
                </SwipeRow>
              ))}
            </section>
          ))
        )}
      </div>

      {selected && (
        <ReelDetail
          reel={selected}
          backLabel={heading ?? 'Reels'}
          position={index >= 0 ? { at: index + 1, of: flat.length } : null}
          onPrev={index > 0 ? () => step(-1) : null}
          onNext={index >= 0 && index < flat.length - 1 ? () => step(1) : null}
          onClose={() => setSelectedId(null)}
          activeTag={tag}
          onTag={pickTag}
          onArchive={() => (selected.archived ? restore(selected) : archive(selected))}
          onDelete={() => setConfirmDelete(selected)}
          onNotBS={reeval ? () => notBS(selected) : null}
          onImplement={implement ? () => doImplement(selected) : null}
          implementSent={implementedIds.has(selected.id)}
          catNames={catsOf(selected.id).map((c) => c.name)}
          sortChoices={sortChoices}
          inCatIds={new Set(catsOf(selected.id).map((c) => c.id))}
          onToggleCat={catApi ? (c, on) => void catApi.setReels(c.id, [selected.id], on).catch(fail('re-sort the reel')) : null}
          onCategorize={catApi ? () => setSheetFor(selected.id) : null}
        />
      )}

      {swipe && (
        <SwipeReview
          decks={decks}
          byId={byId}
          initial={swipe.initial}
          paused={!!confirmDelete}
          onClose={() => setSwipe(null)}
          onKeep={keep}
          onDiscard={discard}
          onImplement={implement ? doImplement : undefined}
          implemented={implementedIds}
          undo={undo ? { label: undo.label.replace(/:$/, ''), run: undoLast } : null}
          onOpenFull={(r) => {
            setSwipe(null);
            openReel(r);
          }}
        />
      )}
      {sheetFor && catApi && (items ?? []).some((r) => r.id === sheetFor) && (
        <CategorySheet
          reelTitle={(items ?? []).find((r) => r.id === sheetFor)?.title ?? ''}
          cats={cats}
          inCats={new Set(catsOf(sheetFor).map((c) => c.id))}
          onToggle={(c, on) => void catApi.setReels(c.id, [sheetFor], on).catch(fail('update the category'))}
          onCreate={(name, s) => catApi.create(name, s, [sheetFor]).catch(fail('make the category'))}
          onClose={() => setSheetFor(null)}
        />
      )}
      {showManage && catApi && (
        <ManageCategories
          cats={cats}
          counts={liveCatCounts}
          divisionSides={divisionSides}
          onCreate={(name, s) => catApi.create(name, s).catch(fail('make the category'))}
          onSide={(c, s) => void catApi.setSide(c.id, s).catch(fail('change the category'))}
          onRename={(c, name) => void catApi.rename(c.id, name).catch(fail('rename the category'))}
          onDelete={(c) => {
            if (view === `cat:${c.id}`) open('home');
            void catApi.remove(c.id).catch(fail('delete the category'));
          }}
          onDivisionSide={(b, s) => void catApi.setDivisionSide(b, s).catch(fail('move the division'))}
          onClose={() => setShowManage(false)}
        />
      )}

      {/* While swiping, Undo lives in the swipe screen's top bar instead, off the reel. */}
      {undo &&
        !swipe &&
        createPortal(
          <div
            role="status"
            className="fixed left-1/2 z-[60] flex w-[min(24rem,calc(100vw-1.5rem))] -translate-x-1/2 items-center gap-3 rounded-2xl border border-white/12 bg-app/90 px-4 py-3 shadow-lg backdrop-blur-md bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6"
          >
            <p className="min-w-0 flex-1 truncate text-[13px] text-white/80">
              {undo.label} <span className="font-semibold text-white">{undo.strong}</span>
            </p>
            <button
              onClick={undoLast}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3 py-2 text-[13px] font-bold text-white hover:bg-white/15"
            >
              <Undo2 size={13} /> Undo
            </button>
          </div>,
          document.body,
        )}

      {confirmDelete &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center"
            onClick={() => setConfirmDelete(null)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="reel-delete-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-white/12 bg-app p-4 shadow-xl"
            >
              <p id="reel-delete-title" className="text-[15px] font-bold text-white">
                Delete this reel for good?
              </p>
              <p className="mt-1 text-[13px] leading-snug text-white/60">
                <span className="text-white/85">{confirmDelete.title}</span> and its review are removed and can't be brought back.
                Archive keeps it out of the way instead.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  autoFocus
                  onClick={() => setConfirmDelete(null)}
                  className="cursor-pointer rounded-full border border-white/12 bg-white/[0.06] px-4 py-2 text-[13px] font-semibold text-white/80 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmRemove}
                  className="flex cursor-pointer items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/20 px-4 py-2 text-[13px] font-bold text-red-200 hover:bg-red-500/30"
                >
                  <Trash2 size={13} /> Delete
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/**
 * Touch swipe on a card, the same meaning as Swipe Review: left past SWIPE_PX
 * keeps (or restores, in Archived), right discards (or, in Archived, asks to
 * delete for good). Only touch and pen drag; a mouse clicks as normal, and
 * desktop uses the buttons in the opened reel. A mostly vertical move is left
 * to the page scroll.
 */
function SwipeRow({
  children,
  left,
  right,
  onSwipeLeft,
  onSwipeRight,
}: {
  children: ReactNode;
  left: { label: string; tone: 'keep' | 'danger' };
  right: { label: string; tone: 'keep' | 'danger' };
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const reset = () => {
    start.current = null;
    setDragging(false);
    setDx(0);
  };

  const onDown = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY };
    swiped.current = false;
  };
  const onMove = (e: ReactPointerEvent) => {
    const s = start.current;
    if (!s) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!dragging) {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) {
        start.current = null;
        return;
      }
      if (Math.abs(mx) < 10) return;
      setDragging(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    setDx(mx);
  };
  const onUp = () => {
    if (dragging) {
      swiped.current = true;
      if (dx <= -SWIPE_PX) onSwipeLeft();
      else if (dx >= SWIPE_PX) onSwipeRight();
    }
    reset();
  };

  const past = Math.abs(dx) >= SWIPE_PX;
  return (
    <div className="relative overflow-hidden rounded-2xl">
      {dx !== 0 && (
        <div
          aria-hidden
          className={`absolute inset-0 flex items-center px-5 text-[14px] font-bold uppercase tracking-wide ${
            dx > 0
              ? `justify-start ${past ? 'bg-red-500/35 text-red-100' : 'bg-red-500/15 text-red-300'}`
              : `justify-end ${past ? 'bg-emerald-500/35 text-white' : 'bg-emerald-500/15 text-emerald-300'}`
          }`}
        >
          {/* Dragging right uncovers the left edge (discard), dragging left the right edge (keep). */}
          {dx > 0 ? (
            <span className="flex items-center gap-1.5">
              {right.tone === 'danger' && right.label === 'Delete' ? <Trash2 size={15} /> : <Archive size={15} />} {right.label}
            </span>
          ) : (
            <span className="flex items-center gap-1.5">
              {left.label} <Check size={15} />
            </span>
          )}
        </div>
      )}
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={reset}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.preventDefault();
            e.stopPropagation();
            swiped.current = false;
          }
        }}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, touchAction: 'pan-y' }}
        className={`relative bg-app ${dragging ? '' : 'transition-transform duration-200'}`}
      >
        {children}
      </div>
    </div>
  );
}

/** Full-width first box in the home grid: every reel in this view, opens All. */
function TotalTile({ count, archived, implemented, onClick }: { count: number; archived: number; implemented: number; onClick: () => void }) {
  const extra = [implemented > 0 ? `${implemented} implemented` : '', archived > 0 ? `${archived} archived` : ''].filter(Boolean).join(' · ');
  return (
    <button
      onClick={onClick}
      className="col-span-2 flex cursor-pointer items-end justify-between gap-3 rounded-2xl border border-brand-400/30 bg-brand-500/[0.08] p-4 text-left transition-colors hover:border-brand-400/50 hover:bg-brand-500/[0.12] sm:col-span-3"
    >
      <span className="flex flex-col gap-1">
        <span className="text-[15px] font-bold leading-snug text-white">Total reels</span>
        {extra && <span className="text-[12.5px] font-semibold text-white/45">plus {extra}</span>}
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-3xl font-extrabold leading-none text-white">{count}</span>
        <span className="text-[12.5px] font-semibold text-white/45">{count === 1 ? 'reel' : 'reels'}</span>
      </span>
    </button>
  );
}

function SpecialTile({ label, count, onClick, danger = false }: { label: string; count: number; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 transition-colors hover:bg-white/[0.06]"
    >
      <span className="text-[14px] font-semibold text-white/70">{label}</span>
      <span className={`text-[14px] font-bold ${danger && count > 0 ? 'text-red-300' : 'text-white'}`}>{count}</span>
    </button>
  );
}

function TagChip({ tag, on, onClick, count }: { tag: string; on: boolean; onClick: () => void; count?: number }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
        on ? 'border-brand-400/45 bg-brand-500/20 text-brand-300' : 'border-white/10 bg-white/[0.04] text-white/55 hover:text-white'
      }`}
    >
      #{tag}
      {count !== undefined && <span className="ml-1 text-white/35">{count}</span>}
    </button>
  );
}

export function ScoreBadge({ score, size = 'sm' }: { score: number | null; size?: 'sm' | 'lg' }) {
  return (
    <span
      aria-label={score === null ? 'Not rated' : `Score ${score} out of 10`}
      className={`flex shrink-0 items-center justify-center rounded-xl border font-mono font-bold ${SCORE_STYLE[scoreTone(score)]} ${
        size === 'lg' ? 'h-10 w-10 text-[15px]' : 'h-8 w-8 text-[13px]'
      }`}
    >
      {score ?? '–'}
    </span>
  );
}

function PaidBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11.5px] font-black uppercase tracking-wider text-amber-200">
      Paid
    </span>
  );
}

/** Block-letter section heading (FOR YOU). */
function BlockHeading({ children, className = 'text-white' }: { children: ReactNode; className?: string }) {
  return <p className={`text-[15px] font-black uppercase leading-tight tracking-[0.12em] ${className}`}>{children}</p>;
}

/** The reel is in Muse's re-check queue (set by "Not BS — re-evaluate", cleared by Muse). */
function ReevalBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      title="Re-evaluation requested: Muse will re-check this reel"
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/45 bg-amber-500/15 font-bold uppercase tracking-wide text-amber-200 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[11.5px]'
      }`}
    >
      <RotateCcw size={compact ? 10 : 12} /> {compact ? 'Re-eval' : 'Re-evaluation requested'}
    </span>
  );
}

export function BsBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-red-400/40 bg-red-500/15 px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide text-red-300">
      <Flag size={11} /> BS
    </span>
  );
}

function ReelRow({
  reel,
  cats,
  selected,
  onSelect,
  activeTag,
  onTag,
}: {
  reel: Reel;
  cats: ReelCategory[];
  selected: boolean;
  onSelect: () => void;
  activeTag: string | null;
  onTag: (tag: string) => void;
}) {
  return (
    <article
      className={`rounded-2xl border transition-colors ${
        selected ? 'border-brand-400/50 bg-brand-500/[0.07]' : 'border-white/10 bg-white/[0.03] hover:border-white/20'
      }`}
    >
      <button onClick={onSelect} aria-current={selected || undefined} className="flex w-full cursor-pointer items-start gap-3 p-3 pb-2 text-left">
        <ScoreBadge score={reel.score} />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold leading-snug text-white">{reel.title}</span>
          {headlineOf(reel) !== reel.title && (
            <span className="mt-0.5 line-clamp-2 block text-[13px] font-bold leading-snug text-white/85">{headlineOf(reel)}</span>
          )}
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-white/45">
            {reel.author && <span>{reel.author}</span>}
            {reel.sharedAt && <span>· {formatShared(reel.sharedAt)}</span>}
            {reel.isBS && <BsBadge />}
            {reel.reevalRequested && <ReevalBadge compact />}
            {reel.links.length > 0 && (
              <span className="inline-flex items-center gap-1 text-white/50">
                <Link2 size={12} /> {reel.links.length} link{reel.links.length === 1 ? '' : 's'}
              </span>
            )}
            {reel.links.some((l) => l.paid) && <PaidBadge />}
            {cats.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2 py-0.5 text-[11.5px] font-semibold text-white/75">
                <Tag size={10} /> {c.name}
              </span>
            ))}
          </span>
        </span>
      </button>
      {reel.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3 pb-3 pl-14">
          {reel.tags.map((t) => (
            <TagChip key={t} tag={t} on={activeTag === t} onClick={() => onTag(t)} />
          ))}
        </div>
      )}
    </article>
  );
}

/**
 * The opened reel as a decision screen: video on the left, the verdict pane
 * on the right (stacked on a phone). Headline, verdict, score and Remove all
 * fit without scrolling; everything else sits below the fold.
 */
function ReelDetail({
  reel,
  backLabel,
  position,
  onPrev,
  onNext,
  onClose,
  activeTag,
  onTag,
  onArchive,
  onDelete,
  catNames,
  onCategorize,
  onNotBS,
  sortChoices,
  inCatIds,
  onToggleCat,
  onImplement,
  implementSent,
}: {
  reel: Reel;
  backLabel: string;
  position: { at: number; of: number } | null;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
  activeTag: string | null;
  onTag: (tag: string) => void;
  onArchive: () => void;
  onDelete: () => void;
  catNames: string[];
  onCategorize: (() => void) | null;
  onNotBS: (() => void) | null;
  sortChoices: ReelCategory[];
  inCatIds: Set<string>;
  onToggleCat: ((cat: ReelCategory, on: boolean) => void) | null;
  onImplement: (() => void) | null;
  implementSent: boolean;
}) {
  const ig = safeLink(reel.igUrl);
  const headline = headlineOf(reel);
  // The yes/no text: Muse's personal verdict when it has one, else the review.
  const verdictText = reel.forYou || reel.verdict;
  // "Implement": Muse tries to do what the reel shows.
  const implementBtn = onImplement && (
    <button
      onClick={onImplement}
      disabled={implementSent}
      title="Ask Muse to do what this reel shows (I)"
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2.5 text-[13px] font-black uppercase tracking-wide ${
        implementSent
          ? 'cursor-default border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
          : 'cursor-pointer border-brand-400/50 bg-brand-500/20 text-brand-300 hover:bg-brand-500/30'
      }`}
    >
      {implementSent ? <Check size={15} strokeWidth={3} /> : <Zap size={15} />} {implementSent ? 'Sent to Muse' : 'Implement'}
    </button>
  );
  // "Sort into": tap to put the reel in a section or take it out (a reel can be in several).
  const sortRow =
    onToggleCat && sortChoices.length > 0 ? (
      <div className="flex flex-wrap gap-1.5">
        <p className="w-full text-[11px] font-black uppercase tracking-[0.14em] text-white/40">Sort into</p>
        {sortChoices.map((c) => {
          const on = inCatIds.has(c.id);
          return (
            <button
              key={c.id}
              onClick={() => onToggleCat(c, !on)}
              aria-pressed={on}
              className={`cursor-pointer rounded-xl border px-3 py-2 text-[13px] font-semibold transition-colors ${
                on ? 'border-orange-400/60 bg-orange-500/20 text-orange-100' : 'border-white/12 bg-white/[0.04] text-white/70 hover:text-white'
              }`}
            >
              {on && <Check size={13} className="-ml-0.5 mr-1 inline align-[-2px]" strokeWidth={3} />}
              {c.name}
            </button>
          );
        })}
      </div>
    ) : null;
  // BS reels get "Not BS — re-evaluate"; once sent, a badge takes its place.
  const notBsButton = (size: 'sm' | 'lg') =>
    onNotBS && (
      <button
        onClick={onNotBS}
        title="Un-flag and ask Muse for a fresh review"
        className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 font-black uppercase tracking-wide text-amber-100 hover:bg-amber-500/30 ${
          size === 'lg' ? 'px-4 py-2.5 text-[13px]' : 'px-2.5 py-1.5 text-[11.5px]'
        }`}
      >
        <RotateCcw size={size === 'lg' ? 15 : 12} strokeWidth={2.5} /> Not BS — re-evaluate
      </button>
    );
  const requested = (size: 'sm' | 'lg') => (
    <button
      disabled
      className={`flex min-w-0 cursor-default items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 text-left font-semibold leading-tight text-amber-100/90 ${
        size === 'lg' ? 'px-4 py-2.5 text-[13px]' : 'px-2.5 py-1 text-[11.5px]'
      }`}
    >
      <RotateCcw size={size === 'lg' ? 15 : 12} className="shrink-0" /> Re-evaluation requested — Muse is re-checking this
    </button>
  );
  const phoneAction = reel.reevalRequested ? requested('sm') : reel.isBS ? notBsButton('sm') : null;
  const deskAction = reel.reevalRequested ? requested('lg') : reel.isBS ? notBsButton('lg') : null;
  const navBtn =
    'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/70 hover:text-white disabled:cursor-default disabled:opacity-30';
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          onClick={onClose}
          className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] font-semibold text-white/75 hover:text-white"
        >
          <ArrowLeft size={14} className="shrink-0" /> <span className="truncate">{backLabel}</span>
        </button>
        <span className="flex-1" />
        <span className="hidden text-[12px] text-white/35 xl:inline">← → move · Del remove · A archive · C category · I implement</span>
        {onCategorize && (
          <button
            onClick={onCategorize}
            title="Put in a category (C)"
            aria-label={catNames.length ? `Categories: ${catNames.join(', ')}` : 'Put in a category'}
            className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 text-[13px] font-semibold text-white/75 hover:text-white"
          >
            <Tag size={14} />
            <span className="hidden max-w-[14rem] truncate sm:inline">{catNames.length ? catNames.join(', ') : 'Category'}</span>
            {catNames.length > 0 && <span className="font-mono text-[12px] sm:hidden">{catNames.length}</span>}
          </button>
        )}
        {position && (
          <span className="font-mono text-[12px] text-white/45">
            {position.at} / {position.of}
          </span>
        )}
        <button onClick={onPrev ?? undefined} disabled={!onPrev} aria-label="Previous reel" className={navBtn}>
          <ChevronLeft size={16} />
        </button>
        <button onClick={onNext ?? undefined} disabled={!onNext} aria-label="Next reel" className={navBtn}>
          <ChevronRight size={16} />
        </button>
      </div>

      <div className="flex flex-col gap-3 lg:h-[calc(100dvh-11.5rem)] lg:min-h-[460px] lg:flex-row">
        {/* Keyed by reel, so moving between reels swaps the one frame rather than stacking them. */}
        <VideoBox key={reel.id} igUrl={reel.igUrl} className="h-[30dvh] lg:h-full lg:w-[340px] lg:shrink-0" />

        <section aria-label="Verdict" className="flex min-h-0 flex-col gap-2.5 rounded-2xl border border-white/12 bg-white/[0.04] p-3.5 lg:flex-1 lg:p-5">
          <p className="line-clamp-3 text-[17px] font-black uppercase leading-[1.18] tracking-[0.03em] text-white lg:line-clamp-4 lg:text-[23px]">
            {headline}
          </p>
          {/* Phone: score and BS ride on the verdict's label line, so the button row
              below stays one line and clear of the floating Jarvis orb in the corner. */}
          <div className="flex items-center gap-2 lg:hidden">
            <ScoreBadge score={reel.score} />
            {reel.isBS && <BsBadge />}
            {phoneAction ?? (
              <p className={`text-[11.5px] font-black uppercase tracking-[0.14em] ${reel.forYou ? 'text-brand-300' : 'text-white/45'}`}>
                {reel.forYou ? 'For you' : 'Verdict'}
              </p>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1 custom-scrollbar max-lg:max-h-[13dvh]">
            <p
              className={`text-[11.5px] font-black uppercase tracking-[0.14em] ${phoneAction ? '' : 'hidden'} lg:block ${reel.forYou ? 'text-brand-300' : 'text-white/45'}`}
            >
              {reel.forYou ? 'For you' : 'Verdict'}
            </p>
            <p className="text-[14.5px] leading-relaxed text-white/90 lg:mt-1 lg:text-[16px]">{verdictText || 'No verdict yet.'}</p>
            {implementBtn && <div className="mt-3 lg:hidden">{implementBtn}</div>}
            {sortRow && <div className="mt-3 lg:hidden">{sortRow}</div>}
          </div>
          {sortRow && <div className="hidden lg:block">{sortRow}</div>}
          <div className="flex items-center gap-2 border-t border-white/8 pt-2.5 lg:flex-wrap">
            <span className="hidden items-center gap-2 lg:flex">
              <ScoreBadge score={reel.score} size="lg" />
              {reel.isBS && <BsBadge />}
            </span>
            <span className="hidden flex-1 lg:block" />
            {implementBtn && <span className="hidden lg:contents">{implementBtn}</span>}
            {deskAction && <span className="hidden lg:contents">{deskAction}</span>}
            <button
              onClick={onDelete}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-red-400/50 bg-red-500/25 px-5 py-2.5 text-[14px] font-black uppercase tracking-wide text-red-100 hover:bg-red-500/40 lg:order-last"
            >
              <X size={16} strokeWidth={3} /> Remove
            </button>
            <button
              onClick={onArchive}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3.5 py-2.5 text-[13px] font-semibold text-white/80 hover:text-white"
            >
              {reel.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />} {reel.archived ? 'Restore' : 'Archive'}
            </button>
          </div>
        </section>
      </div>

      {/* Below the fold: only when more is wanted before deciding. */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[13px] leading-relaxed text-white/70">
        <div>
          <p className="text-[15px] font-bold leading-snug text-white">{reel.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-white/45">
            {reel.author && <span>{reel.author}</span>}
            {reel.sharedAt && <span>· {formatShared(reel.sharedAt)}</span>}
            {reel.bucket && <span>· {reel.bucket}{reel.subcat ? ` › ${reel.subcat}` : ''}</span>}
            {catNames.length > 0 && <span>· 🏷 {catNames.join(', ')}</span>}
          </p>
        </div>
        {reel.whatItIs && reel.whatItIs !== headline && <Detail label="What this reel is about">{reel.whatItIs}</Detail>}
        {reel.links.length > 0 && (
          <Detail label={`Links (${reel.links.length})`}>
            <ul className="mt-1 flex flex-col gap-1.5">
              {reel.links.map((l, i) => (
                <li key={i}>
                  <LinkRow link={l} />
                </li>
              ))}
            </ul>
          </Detail>
        )}
        {reel.forYou && reel.verdict && <Detail label="Muse's review">{reel.verdict}</Detail>}
        {reel.claims.length > 0 && (
          <Detail label="What it claims vs what's true">
            <ul className="mt-1 flex flex-col gap-2">
              {reel.claims.map((c, i) => (
                <li key={i} className="rounded-xl border border-white/8 bg-white/[0.02] p-2.5">
                  <div className="flex items-start gap-2">
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11.5px] font-bold uppercase tracking-wide ${CLAIM_STYLE[c.status]}`}>
                      {c.status}
                    </span>
                    <span className="text-white/85">{c.claim}</span>
                  </div>
                  {c.evidence && <p className="mt-1 text-[12.5px] text-white/50">{c.evidence}</p>}
                </li>
              ))}
            </ul>
          </Detail>
        )}
        {reel.nextAction && <Detail label="Next action">{reel.nextAction}</Detail>}
        {reel.sources.length > 0 && (
          <Detail label="Sources">
            <ul className="mt-1 flex flex-col gap-1">
              {reel.sources.map((src, i) => {
                const href = safeLink(src.url);
                return (
                  <li key={i}>
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-300 hover:underline">
                        {src.label || href} <ExternalLink size={12} />
                      </a>
                    ) : (
                      <span>{src.label}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Detail>
        )}
        {reel.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {reel.tags.map((t) => (
              <TagChip key={t} tag={t} on={activeTag === t} onClick={() => onTag(t)} />
            ))}
          </div>
        )}
        {ig && (
          <a
            href={ig}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1.5 rounded-full border border-brand-400/30 px-3 py-2 text-[13px] font-semibold text-brand-300 hover:bg-brand-500/15"
          >
            Open on Instagram <ExternalLink size={13} />
          </a>
        )}
      </div>
    </div>
  );
}

/** How long the embed gets to load before the page gives up and shows the fallback. */
const EMBED_TIMEOUT_MS = 12000;

/**
 * One Instagram embed, only ever for the selected reel. A link that isn't an
 * Instagram reel/post, or a frame that never loads, shows a clean
 * "can't play here" box instead of a grey iframe.
 */
export function VideoBox({ igUrl, className, mediaOnly = false }: { igUrl: string; className: string; /** Clip Instagram's header and footer at every width, leaving only the video (Swipe Review). */ mediaOnly?: boolean }) {
  const src = embedUrl(igUrl);
  const ig = safeLink(igUrl);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    if (!src) return;
    const t = window.setTimeout(() => setState((s) => (s === 'loading' ? 'failed' : s)), EMBED_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [src]);

  const frame = `relative mx-auto w-full max-w-[360px] shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-black/40 ${className}`;

  if (!src || state === 'failed') {
    return (
      <div className={`${frame} flex flex-col items-center justify-center gap-3 p-6 text-center`}>
        <VideoOff size={26} className="text-white/35" />
        <p className="text-[13px] leading-snug text-white/55">
          {ig ? "This reel can't play here." : 'No Instagram link saved for this reel.'}
        </p>
        {ig && (
          <a
            href={ig}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-brand-400/30 px-3 py-2 text-[13px] font-semibold text-brand-300 hover:bg-brand-500/15"
          >
            Open on Instagram <ExternalLink size={13} />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className={frame}>
      {state === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 size={20} className="animate-spin text-white/40" />
        </div>
      )}
      <iframe
        src={src}
        title="Instagram reel"
        loading="lazy"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setState('ready')}
        onError={() => setState('failed')}
        // On a phone the frame is short, so Instagram's profile strip is pushed up out of view to leave room for the video.
        // mediaOnly: 17px wider so Instagram's scrollbar falls outside the window, header (54px) above it, footer below it.
        style={mediaOnly ? { top: -54, left: 0, width: 'calc(100% + 17px)', height: 'calc(100% + 360px)' } : undefined}
        className={`absolute inset-x-0 w-full border-0 transition-opacity ${mediaOnly ? '' : '-top-[54px] h-[calc(100%+54px)] lg:top-0 lg:h-full'} ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}

/** One mentioned product/tool. Paid ones get an amber border and badge so they can't be missed. */
function LinkRow({ link }: { link: ReelLink }) {
  const href = link.url ? safeLink(link.url) : null;
  const body = (
    <>
      <span className="flex items-start gap-2">
        <span className={`min-w-0 flex-1 font-semibold ${href ? 'text-brand-300' : 'text-white/85'}`}>
          {link.label || href}
          {href && <ExternalLink size={12} className="ml-1 inline align-[-1px]" />}
        </span>
        {link.paid && <PaidBadge />}
      </span>
      {link.note && <span className={`mt-0.5 block text-[12.5px] leading-snug ${link.paid ? 'text-amber-100/80' : 'text-white/50'}`}>{link.note}</span>}
    </>
  );
  const cls = `block rounded-xl border p-2.5 ${link.paid ? 'border-amber-400/45 bg-amber-500/[0.08]' : 'border-white/8 bg-white/[0.02]'}`;
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${cls} hover:bg-white/[0.05]`}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[12px] font-bold uppercase tracking-wide text-white/40">{label}</p>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function Message({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[13px] leading-snug text-white/55">
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <p>{children}</p>
    </div>
  );
}
