/**
 * Internships: JasMehr's control panel for the internship hunt Muse runs.
 *
 * Muse (a separate agent) writes and scores the entries; this page only reads
 * them live and lets him move each one along (queue it for Muse to apply,
 * mark applied, done, skip) and keep notes. Nothing is ever deleted here:
 * there is no delete control, and the rules forbid it anyway.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  SlidersHorizontal,
  ExternalLink,
  Link2Off,
  Send,
  CheckCheck,
  Check,
  SkipForward,
  ChevronDown,
  Mail,
  Undo2,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { NOTES_MAX, subscribeInternships, updateInternship } from './internshipsClient';
import { mirrorToMuse } from '../jarvis/museInbox';
import {
  EMPTY_FILTERS,
  SECTION_ORDER,
  countInternships,
  daysUntil,
  failsStipendFloor,
  groupIntoSections,
  isMayJulWindow,
  matchesFilters,
  museDueTodayTask,
  parseDeadline,
  safeLink,
  shortPlace,
  shortStipend,
  UNKNOWN_PAY,
  SOON_DAYS,
  type InternshipFilters,
  type SectionId,
} from './logic';
import {
  INTERNSHIP_STATUSES,
  type EmailStage,
  type Internship,
  type InternshipPatch,
  type InternshipStatus,
} from './types';

type SaveState = 'saving' | 'saved' | 'error';

interface StatusChange {
  id: string;
  title: string;
  from: InternshipStatus;
  to: InternshipStatus;
}

const UNDO_MS = 6000;

const STATUS_LABEL: Record<InternshipStatus, string> = {
  'to-review': 'To review',
  'apply-queue': 'In apply queue',
  applied: 'Applied',
  done: 'Done',
  skipped: 'Skipped',
  closed: 'Closed',
};

const ACTIONS: { status: InternshipStatus; full: string; icon: typeof Send }[] = [
  { status: 'apply-queue', full: 'Apply to this', icon: Send },
  { status: 'applied', full: 'Mark applied', icon: CheckCheck },
  { status: 'done', full: 'Done', icon: Check },
  { status: 'skipped', full: 'Skip', icon: SkipForward },
];

const STAGE_STYLE: Record<EmailStage, string> = {
  offer: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  interview: 'border-brand-400/40 bg-brand-500/15 text-brand-300',
  assessment: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
  acknowledged: 'border-white/15 bg-white/[0.06] text-white/65',
  rejected: 'border-red-400/40 bg-red-500/15 text-red-300',
};

/** Company size rating badge: top-tier stands out, unknown stays quiet. */
const TIER_STYLE = (tier: string): string =>
  /top/i.test(tier)
    ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
    : /solid|mid/i.test(tier)
      ? 'border-brand-400/35 bg-brand-500/10 text-brand-300'
      : 'border-white/15 bg-white/[0.06] text-white/55';

const formatWhen = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
};

/** Data side: the live listener and the narrow writes, scoped to the signed-in user. */
export default function InternshipsHub() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const [items, setItems] = useState<Internship[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;
    setLoadError(null);
    return subscribeInternships(
      uid,
      (next) => {
        setItems(next);
        setLoadError(null);
      },
      setLoadError,
    );
  }, [uid]);

  return (
    <InternshipsView
      items={items}
      loadError={loadError}
      save={(id, patch) => (uid ? updateInternship(uid, id, patch) : Promise.reject(new Error('Not signed in.')))}
      sendToMuse={(text) => (uid ? mirrorToMuse(uid, text, 'app-text') : Promise.resolve(false))}
    />
  );
}

/** Display side: sections, filters, cards and actions. Knows nothing about Firestore. */
export function InternshipsView({
  items,
  loadError,
  save,
  sendToMuse,
}: {
  items: Internship[] | null;
  loadError: string | null;
  save: (id: string, patch: InternshipPatch) => Promise<void>;
  /** Drops a task in Muse's coach-inbox; true once Firestore has it. */
  sendToMuse?: (text: string) => Promise<boolean>;
}) {
  const toast = useToast();
  const [museState, setMuseState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [filters, setFilters] = useState<InternshipFilters>(EMPTY_FILTERS);
  const [showHidden, setShowHidden] = useState(false);
  // Status and the yes/no filters fold away behind one Filters button.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<SectionId>>(() => new Set(['done']));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [saves, setSaves] = useState<Record<string, SaveState>>({});
  const [undo, setUndo] = useState<StatusChange | null>(null);
  const saveTimers = useRef(new Map<string, number>());

  // The undo bar lives for a few seconds after each status change.
  useEffect(() => {
    if (!undo) return;
    const t = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(t);
  }, [undo]);

  const markSave = (id: string, state: SaveState) => {
    setSaves((s) => ({ ...s, [id]: state }));
    // One pending clear per card, so an older save's timer can't wipe a newer tick.
    window.clearTimeout(saveTimers.current.get(id));
    saveTimers.current.delete(id);
    if (state === 'saved') {
      saveTimers.current.set(
        id,
        window.setTimeout(() => {
          saveTimers.current.delete(id);
          setSaves((s) => {
            const { [id]: _cleared, ...rest } = s;
            return rest;
          });
        }, 1800),
      );
    }
  };

  const write = async (id: string, patch: InternshipPatch): Promise<boolean> => {
    markSave(id, 'saving');
    try {
      await save(id, patch);
      markSave(id, 'saved');
      return true;
    } catch (err) {
      markSave(id, 'error');
      toast.show({ kind: 'warning', title: "Couldn't save", message: (err as Error).message || 'Try again in a moment.' });
      return false;
    }
  };

  const setStatus = (item: Internship, to: InternshipStatus) => {
    if (item.status === to) return;
    setUndo({ id: item.id, title: item.company, from: item.status, to });
    void write(item.id, { status: to });
  };

  const undoLast = () => {
    if (!undo) return;
    const change = undo;
    setUndo(null);
    void write(change.id, { status: change.from });
  };

  const counts = useMemo(() => countInternships(items ?? []), [items]);
  const sections = useMemo(
    () => groupIntoSections((items ?? []).filter((i) => matchesFilters(i, filters))),
    [items, filters],
  );
  const hiddenCount = useMemo(() => (items ?? []).filter((i) => i.status === 'skipped' || i.status === 'closed').length, [items]);
  const revealHidden = showHidden || filters.status === 'skipped' || filters.status === 'closed';
  const visibleSections = SECTION_ORDER.filter((s) => sections[s.id].length > 0 && (s.id !== 'hidden' || revealHidden));
  const extraFilters = [filters.status !== 'all', filters.remoteOnly, filters.fundedOnly, filters.autoOnly, showHidden].filter(Boolean).length;
  const filtersActive =
    filters.search.trim() !== '' || filters.status !== 'all' || filters.remoteOnly || filters.fundedOnly || filters.autoOnly || filters.dueSoon || filters.dueToday;

  // Sends the whole of today's list, not just what the filters show.
  const askMuseForToday = async () => {
    if (!sendToMuse || museState === 'sending') return;
    const today = groupIntoSections(items ?? []).today;
    if (today.length === 0) return;
    setMuseState('sending');
    const label = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
    const ok = await sendToMuse(museDueTodayTask(today, label));
    setMuseState(ok ? 'sent' : 'idle');
    if (ok) toast.show({ kind: 'info', title: 'Sent to Muse', message: `Muse will send you today's ${today.length} deadline${today.length === 1 ? '' : 's'}.` });
    else toast.show({ kind: 'warning', title: "Couldn't reach Muse", message: 'Try again in a moment.' });
  };

  const toggleSet = <T,>(setter: (fn: (prev: Set<T>) => Set<T>) => void, key: T) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pb-8">
      {/* The counters double as quick filters: tap one to see just those, tap it again for everything. */}
      <button
        onClick={() => setFilters(EMPTY_FILTERS)}
        aria-pressed={!filtersActive}
        className={`flex cursor-pointer items-end justify-between gap-3 rounded-2xl border p-4 text-left transition-colors ${
          !filtersActive ? 'border-brand-400/45 bg-brand-500/10' : 'border-brand-400/30 bg-brand-500/[0.05] hover:bg-brand-500/10'
        }`}
      >
        <span className="flex flex-col gap-1">
          <span className="text-[15px] font-bold leading-snug text-white">Total internships</span>
          <span className="text-[12.5px] font-semibold text-white/45">{filtersActive ? 'Tap to show all' : 'Showing all'}</span>
        </span>
        <span className="text-3xl font-extrabold leading-none text-white">{counts.total}</span>
      </button>
      <div className="grid grid-cols-4 gap-2">
        <StatTile
          label="Due today"
          value={counts.dueToday}
          danger={counts.dueToday > 0}
          on={filters.dueToday}
          onClick={() => setFilters((f) => ({ ...EMPTY_FILTERS, dueToday: !f.dueToday }))}
        />
        <StatTile
          label="This week"
          value={counts.closingSoon}
          danger={counts.closingSoon > 0}
          on={filters.dueSoon}
          onClick={() => setFilters((f) => ({ ...EMPTY_FILTERS, dueSoon: !f.dueSoon }))}
        />
        <StatTile
          label="Queued"
          value={counts.queued}
          accent={counts.queued > 0}
          on={filters.status === 'apply-queue'}
          onClick={() => setFilters((f) => ({ ...EMPTY_FILTERS, status: f.status === 'apply-queue' ? 'all' : 'apply-queue' }))}
        />
        <StatTile
          label="Applied"
          value={counts.applied}
          on={filters.status === 'applied'}
          onClick={() => setFilters((f) => ({ ...EMPTY_FILTERS, status: f.status === 'applied' ? 'all' : 'applied' }))}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Search by title or company</span>
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            placeholder="Search title or company"
            className="min-h-11 w-full rounded-2xl border border-white/10 bg-white/[0.04] py-2.5 pl-9 pr-3 text-[16px] text-white placeholder:text-white/35 outline-none focus:border-brand-400/50 md:text-[14px]"
          />
        </label>
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          aria-expanded={filtersOpen}
          className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-2xl border px-3.5 text-[14px] font-semibold transition-colors ${
            filtersOpen || extraFilters > 0 ? 'border-brand-400/45 bg-brand-500/15 text-brand-300' : 'border-white/10 bg-white/[0.04] text-white/70 hover:text-white'
          }`}
        >
          <SlidersHorizontal size={15} /> Filters{extraFilters > 0 ? ` (${extraFilters})` : ''}
        </button>
        </div>
        {filtersOpen && (
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="relative">
            <span className="sr-only">Filter by status</span>
            <select
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value as InternshipFilters['status'] }))}
              className="cursor-pointer appearance-none rounded-full border border-white/10 bg-white/[0.04] py-2 pl-3 pr-7 text-[13px] font-semibold text-white/75 outline-none focus:border-brand-400/50"
            >
              <option value="all">All statuses</option>
              {INTERNSHIP_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-white/40" />
          </label>
          <FilterChip on={filters.remoteOnly} onClick={() => setFilters((f) => ({ ...f, remoteOnly: !f.remoteOnly }))}>
            Remote
          </FilterChip>
          <FilterChip on={filters.fundedOnly} onClick={() => setFilters((f) => ({ ...f, fundedOnly: !f.fundedOnly }))}>
            Fully funded
          </FilterChip>
          <FilterChip on={filters.autoOnly} onClick={() => setFilters((f) => ({ ...f, autoOnly: !f.autoOnly }))}>
            Auto-apply
          </FilterChip>
          <FilterChip on={showHidden} onClick={() => setShowHidden((v) => !v)}>
            Show skipped/closed{hiddenCount > 0 ? ` (${hiddenCount})` : ''}
          </FilterChip>
          {filtersActive && (
            <button
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="cursor-pointer px-2 py-2 text-[13px] font-semibold text-white/45 hover:text-white"
            >
              Clear
            </button>
          )}
        </div>
        )}
      </div>

      {loadError ? (
        <Message icon={<AlertTriangle size={16} className="text-amber-400" />}>Couldn't load internships: {loadError}</Message>
      ) : items === null ? (
        <Message icon={<Loader2 size={16} className="animate-spin text-white/40" />}>Loading internships…</Message>
      ) : items.length === 0 ? (
        <Message>
          No internships on this account yet. Muse writes them into your account; if it used a different one, they won't
          show up here.
        </Message>
      ) : visibleSections.length === 0 ? (
        <Message>Nothing matches these filters.</Message>
      ) : (
        visibleSections.map((section) => {
          const list = sections[section.id];
          const isCollapsed = collapsed.has(section.id);
          return (
            <section key={section.id} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => toggleSet(setCollapsed, section.id)}
                  aria-expanded={!isCollapsed}
                  className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 px-1 text-left"
                >
                  <span
                    className={`font-mono text-[12px] font-bold uppercase tracking-widest ${section.id === 'today' ? 'text-rose-300' : 'text-white/60'}`}
                  >
                    {section.label}
                  </span>
                  <span className="font-mono text-[12px] text-white/40">{list.length}</span>
                  {section.hint && <span className="hidden truncate text-[12px] text-white/35 sm:inline">{section.hint}</span>}
                  <ChevronDown
                    size={13}
                    className={`ml-auto shrink-0 self-center text-white/35 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                  />
                </button>
                {section.id === 'today' && sendToMuse && (
                  <button
                    onClick={() => void askMuseForToday()}
                    disabled={museState === 'sending'}
                    className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-semibold text-white/75 hover:border-brand-400/50 hover:text-white disabled:cursor-wait disabled:opacity-60"
                  >
                    {museState === 'sending' ? <Loader2 size={12} className="animate-spin" /> : museState === 'sent' ? <Check size={12} /> : <Send size={12} />}
                    {museState === 'sent' ? 'Sent to Muse' : 'Muse, send me this'}
                  </button>
                )}
              </div>
              {!isCollapsed &&
                list.map((item) => (
                  <InternshipRow
                    key={item.id}
                    item={item}
                    expanded={expanded.has(item.id)}
                    onToggleExpand={() => toggleSet(setExpanded, item.id)}
                    save={saves[item.id]}
                    onStatus={(to) => setStatus(item, to)}
                    onNotes={(notes) => void write(item.id, { notes })}
                  />
                ))}
            </section>
          );
        })
      )}

      {undo &&
        createPortal(
          <div
            role="status"
            className="fixed left-1/2 z-[60] flex w-[min(24rem,calc(100vw-1.5rem))] -translate-x-1/2 items-center gap-3 rounded-2xl border border-white/12 bg-app/90 px-4 py-3 shadow-lg backdrop-blur-md bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6"
          >
            <p className="min-w-0 flex-1 truncate text-[13px] text-white/80">
              <span className="font-semibold text-white">{undo.title}</span> → {STATUS_LABEL[undo.to]}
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
    </div>
  );
}

function StatTile({
  label,
  value,
  on,
  onClick,
  accent = false,
  danger = false,
}: {
  label: string;
  value: number;
  on: boolean;
  onClick: () => void;
  accent?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border px-1 py-2.5 transition-colors ${
        on ? 'border-brand-400/45 bg-brand-500/10' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
      }`}
    >
      <span className={`text-xl font-extrabold leading-none ${danger ? 'text-red-300' : accent ? 'text-brand-300' : 'text-white'}`}>
        {value}
      </span>
      <span className="mt-1 truncate text-[12px] font-semibold text-white/50">{label}</span>
    </button>
  );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`cursor-pointer rounded-full border px-3 py-2 text-[13px] font-semibold transition-colors ${
        on ? 'border-brand-400/45 bg-brand-500/20 text-brand-300' : 'border-white/10 bg-white/[0.04] text-white/55 hover:text-white'
      }`}
    >
      {children}
    </button>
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

function Badge({ children, className }: { children: ReactNode; className: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide ${className}`}>
      {children}
    </span>
  );
}

function deadlineInfo(text: string): { label: string; tone: 'soon' | 'passed' | 'normal' } | null {
  if (!text) return null;
  const date = parseDeadline(text);
  if (!date) return { label: text, tone: 'normal' };
  const days = daysUntil(date);
  if (days < 0) return { label: `${text} · passed`, tone: 'passed' };
  const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `${days} days left`;
  return { label: `${text} · ${when}`, tone: days <= SOON_DAYS ? 'soon' : 'normal' };
}

/**
 * One internship: score, company, and one line of role, place and stipend.
 * Tapping it opens what to do (open the listing, queue, applied, done, skip,
 * each with its name) and the details (deadline, badges, flags, score reason,
 * last email, notes).
 */
function InternshipRow({
  item,
  expanded,
  onToggleExpand,
  save,
  onStatus,
  onNotes,
}: {
  item: Internship;
  expanded: boolean;
  onToggleExpand: () => void;
  save: SaveState | undefined;
  onStatus: (to: InternshipStatus) => void;
  onNotes: (notes: string) => void;
}) {
  const link = safeLink(item.link);
  const deadline = deadlineInfo(item.deadlineText);
  const lowStipend = failsStipendFloor(item);
  const muted = item.status === 'skipped' || item.status === 'closed' || deadline?.tone === 'passed';
  const name = item.company;
  const place = shortPlace(item.locationMode);
  const stipend = shortStipend(item.stipendText);
  // The row's border doubles as the save indicator: green once saved, red if it failed.
  const border =
    save === 'saved' ? 'border-emerald-400/50' : save === 'error' ? 'border-red-400/60' : expanded ? 'border-white/20' : 'border-white/10';

  return (
    <article className={`rounded-xl border bg-white/[0.03] transition-colors ${border} ${muted ? 'opacity-60' : ''}`}>
      <button
        type="button"
        onClick={onToggleExpand}
        aria-expanded={expanded}
        title={item.title}
        className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left"
      >
        <span className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/15 px-1 font-mono text-[14px] font-bold text-brand-300">
          {item.score ?? '-'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            {deadline?.tone === 'soon' && (
              <span role="img" aria-label="Closes within 7 days" title="Closes within 7 days" className="h-2 w-2 shrink-0 rounded-full bg-red-400" />
            )}
            <span className="truncate text-[15px] font-semibold text-white">{name}</span>
            {item.status !== 'to-review' && (
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/65">{STATUS_LABEL[item.status]}</span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-white/55">
            {[item.role, place].filter(Boolean).join(' · ')}
            {stipend && (
              <span className={lowStipend ? 'text-red-300' : stipend === UNKNOWN_PAY ? 'text-white/40' : 'text-white/75'}>
                {item.role || place ? ' · ' : ''}
                {stipend}
              </span>
            )}
          </span>
        </span>
        <ChevronDown size={16} className={`shrink-0 text-white/35 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <div className="flex flex-col gap-2.5 border-t border-white/8 px-3 pb-3 pt-2.5">
          {/* What to do with it, in words. Tapping the one that is on moves it back to review. */}
          <div className="grid grid-cols-2 gap-2">
            {link ? (
              <a
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-brand-400/35 bg-brand-500/15 text-[14px] font-semibold text-brand-300 hover:bg-brand-500/25"
              >
                <ExternalLink size={15} /> Open listing
              </a>
            ) : (
              <span className="col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/8 text-[14px] text-white/40">
                <Link2Off size={15} /> No link saved
              </span>
            )}
            {ACTIONS.map((a) => {
              const active = item.status === a.status;
              const Icon = a.icon;
              return (
                <button
                  key={a.status}
                  type="button"
                  onClick={() => onStatus(active ? 'to-review' : a.status)}
                  aria-pressed={active}
                  className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-[14px] font-semibold transition-colors ${
                    active ? 'border-brand-400/45 bg-brand-500/20 text-brand-300' : 'border-white/10 bg-white/[0.03] text-white/75 hover:text-white'
                  }`}
                >
                  <Icon size={15} /> {active ? `${a.full} ✓` : a.full}
                </button>
              );
            })}
          </div>
          <div>
            <p className="text-[14px] font-semibold leading-snug text-white">{item.role || item.company}</p>
            <p className="mt-0.5 text-[13px] leading-snug text-white/55">
              {[item.role ? item.company : '', item.locationMode, item.stipendText].filter(Boolean).join(' · ')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {deadline && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[12.5px] font-semibold ${
                  deadline.tone === 'soon' ? 'border-red-400/40 bg-red-500/15 text-red-300' : 'border-white/10 bg-white/[0.05] text-white/60'
                }`}
              >
                {deadline.label}
              </span>
            )}
            {item.orgTier && <Badge className={TIER_STYLE(item.orgTier)}>{item.orgTier}</Badge>}
            {lowStipend && <Badge className="border-red-400/40 bg-red-500/10 text-red-300">Below floor</Badge>}
            {item.status === 'closed' && <Badge className="border-white/15 bg-white/[0.06] text-white/55">Closed</Badge>}
            {item.autoApply && <Badge className="border-brand-400/35 bg-brand-500/10 text-brand-300">One-click</Badge>}
            {item.fullyFunded && <Badge className="border-emerald-400/35 bg-emerald-500/10 text-emerald-300">Fully funded</Badge>}
            {isMayJulWindow(item) && <Badge className="border-amber-400/40 bg-amber-500/10 text-amber-300">May-Jul</Badge>}
            {item.emailStage && (
              <Badge className={STAGE_STYLE[item.emailStage]}>
                <Mail size={10} /> {item.emailStage}
              </Badge>
            )}
          </div>

          {item.flags && <p className="text-[13px] leading-snug text-amber-300/90">{item.flags}</p>}
          {!link && (
            <p className="text-[13px] leading-snug text-white/60">
              <span className="font-bold text-red-300">Link missing. </span>
              {item.link ? 'The saved link was not a normal web address, so it is not opened. ' : ''}
              {item.linkNote}
            </p>
          )}
          {item.scoreReason && (
            <p className="text-[13.5px] leading-relaxed text-white/75">
              <span className="font-bold text-white/85">Score: </span>
              {item.scoreReason}
            </p>
          )}
          {item.emailStage && (
            <p className="text-[13px] leading-snug text-white/65">
              <span className="font-bold text-white/80">Last email: </span>
              {item.lastEmailSubject ?? '(no subject)'}
              {item.lastEmailAt ? ` · ${formatWhen(item.lastEmailAt)}` : ''}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate font-mono text-[12px] text-white/40">
              {STATUS_LABEL[item.status]}
              {item.ref ? ` · ${item.ref}` : ''}
              {item.updatedAt ? ` · updated ${formatWhen(item.updatedAt)}` : ''}
            </p>
            <SaveIndicator save={save} />
          </div>
          <NotesField value={item.notes} onSave={onNotes} />
        </div>
      )}
    </article>
  );
}

function SaveIndicator({ save }: { save: SaveState | undefined }) {
  if (!save) return null;
  if (save === 'saving') return <span className="text-[12px] text-white/40">Saving…</span>;
  if (save === 'error') return <span className="text-[12px] font-semibold text-red-300">Not saved</span>;
  return (
    <span className="flex items-center gap-1 text-[12px] font-semibold text-emerald-300">
      <Check size={11} /> Saved
    </span>
  );
}

/**
 * Keeps a local draft while focused so live updates don't clobber typing;
 * saves on blur. React fires no blur when the card unmounts (a section is
 * collapsed, or Muse moves the entry to another section mid-edit), so an
 * unsaved draft is also flushed on unmount.
 */
function NotesField({ value, onSave }: { value: string; onSave: (notes: string) => void }) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  const latest = useRef({ draft, value, onSave });
  latest.current = { draft, value, onSave };

  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);

  useEffect(
    () => () => {
      const { draft: d, value: v, onSave: save } = latest.current;
      if (focused.current && d !== v) save(d);
    },
    [],
  );

  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-bold uppercase tracking-wide text-white/40">Notes</span>
      <textarea
        value={draft}
        maxLength={NOTES_MAX}
        rows={3}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          focused.current = false;
          if (draft !== value) onSave(draft);
        }}
        placeholder="Anything to remember about this one. Saves when you tap away."
        className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[14px] leading-snug text-white placeholder:text-white/30 outline-none focus:border-brand-400/50"
      />
    </label>
  );
}
