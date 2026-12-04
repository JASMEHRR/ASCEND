/**
 * Swipe Review: first a picker of every kind of reel to go through (deadline
 * reels on their own, then by Muse's call, by division, and the ones already
 * kept), then one reel per card.
 *
 * Swipe LEFT = keep, swipe RIGHT = discard (archived, with Undo on the page),
 * swipe UP = implement (sent to Muse, with Undo). What a swipe will do shows
 * behind the card as it moves, never over the reel. Under each reel: Muse's
 * call on the front, then what is good about it (or why not), how to use it,
 * and whether to do it now. Keys: ← keep, → discard, ↑ implement, Backspace
 * back one, Esc close. Works only off the reels the page already holds, and
 * only the current card's Instagram embed is ever mounted.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronLeft, Maximize2, Rocket, SkipBack, Undo2, X } from 'lucide-react';
import { cardAnswers, headlineOf, quickCall, reelDeadline, type Deck, type QuickCall } from './logic';
import type { Reel } from './types';
import { VideoBox } from './ReelsHub';

/** How far a sideways drag must go to decide, or a quick flick past FLICK_PX. */
const SWIPE_PX = 70;
/** Up sends a task to Muse, so it asks for a little more travel than sideways. */
const UP_PX = 90;
const FLICK_PX = 25;
const UP_FLICK_PX = 45;
const FLICK_SPEED = 0.45; // px per ms
const FLY_MS = 220;
/** The gap left in the swipe layer over the video, so Instagram's play button still takes taps. */
const PLAY_HOLE = 120;

type Choice = 'keep' | 'discard' | 'implement';

const CALL: Record<QuickCall, { label: string; className: string }> = {
  asap: { label: '🔥 Do ASAP', className: 'bg-emerald-500 text-white' },
  worth: { label: '👍 Worth it', className: 'bg-amber-400 text-black' },
  crap: { label: '💩 Crap', className: 'bg-red-500 text-white' },
  unrated: { label: 'Not rated yet', className: 'bg-white/85 text-black' },
};

const NOW_TONE = { now: 'text-emerald-300', later: 'text-amber-300', no: 'text-red-300' } as const;

/**
 * What sits behind the card. Each label sits on the edge the card uncovers:
 * dragging left uncovers the right edge (keep), right the left edge (discard),
 * up the bottom edge (implement). Same layout as the list rows.
 */
const BEHIND: Record<Choice, { label: string; place: string; soft: string; strong: string; Icon: typeof Check }> = {
  keep: { label: 'Keep', place: 'items-center justify-end', soft: 'bg-emerald-500/20 text-emerald-300', strong: 'bg-emerald-500/45 text-white', Icon: Check },
  discard: { label: 'Discard', place: 'items-center justify-start', soft: 'bg-red-500/20 text-red-300', strong: 'bg-red-500/45 text-white', Icon: Archive },
  implement: { label: 'Implement', place: 'items-end justify-center', soft: 'bg-brand-500/20 text-brand-300', strong: 'bg-brand-500/45 text-white', Icon: Rocket },
};

const NO_IDS: ReadonlySet<string> = new Set();

export interface SwipeDecks {
  types: Deck[];
  groups: Deck[];
  kept: Deck;
}

/** What is being swiped: a deck's reel ids, frozen when it opens. */
export interface SwipeRun {
  title: string;
  ids: string[];
}

export function SwipeReview({
  decks,
  byId,
  initial,
  paused,
  onClose,
  onKeep,
  onDiscard,
  onImplement,
  implemented = NO_IDS,
  undo,
  onOpenFull,
}: {
  decks: SwipeDecks;
  /** Every reel the page holds, by id, so archived ones drop out as they change. */
  byId: Map<string, Reel>;
  /** Start straight in this run (a list's "Swipe these", the Ending soon chip) instead of the picker. */
  initial: SwipeRun | null;
  /** True while a confirm dialog is open over the flow (keys and swipes pause). */
  paused: boolean;
  onClose: () => void;
  onKeep: (r: Reel) => void;
  onDiscard: (r: Reel) => void;
  /** Swipe up. Absent (signed out), the up swipe and its button are not offered. */
  onImplement?: (r: Reel) => void;
  /** Reels already sent with Implement; they drop out, and come back if Undo takes the task back. */
  implemented?: ReadonlySet<string>;
  /** The page's Undo for the last action, shown in the top bar here instead of over the reel. */
  undo: { label: string; run: () => void } | null;
  onOpenFull: (r: Reel) => void;
}) {
  const [run, setRun] = useState<SwipeRun | null>(initial);
  const [index, setIndex] = useState(0);
  // Discarded or implemented here, until the reel's own state arrives, so it never flashes back.
  const [gone, setGone] = useState<Set<string>>(() => new Set());

  const queue = useMemo(
    () =>
      run
        ? run.ids.map((id) => byId.get(id)).filter((r): r is Reel => !!r && !r.archived && !implemented.has(r.id) && !gone.has(r.id))
        : [],
    [run, byId, implemented, gone],
  );
  useEffect(() => {
    setGone((prev) => {
      const still = [...prev].filter((id) => {
        const r = byId.get(id);
        return !!r && !r.archived && !implemented.has(id);
      });
      return still.length === prev.size ? prev : new Set(still);
    });
  }, [byId, implemented]);

  const at = Math.min(index, queue.length); // queue.length = the end card
  const reel = run ? (queue[at] ?? null) : null;

  const start = (d: Deck) => {
    setRun({ title: d.label, ids: d.reels.map((r) => r.id) });
    setIndex(0);
  };
  const toPicker = () => {
    setRun(null);
    setIndex(0);
  };
  const back = () => setIndex((i) => Math.max(0, Math.min(i, queue.length) - 1));

  // Swipe anywhere on the screen, video included: touches on the Instagram
  // frame never reach this page, so a see-through layer sits over the video
  // (with a gap in the middle for its play button). Only clearly sideways or
  // clearly upward drags count; past the line, or a quick flick, the card flies off.
  const [dx, setDx] = useState(0);
  const [dy, setDy] = useState(0);
  const [fly, setFly] = useState<Choice | null>(null);
  const drag = useRef<{ x: number; y: number; t: number; axis: 'x' | 'up' | null } | null>(null);
  // Keeping moves on to the next reel, so undoing a keep steps back to it too.
  const lastChoice = useRef<Choice | null>(null);
  const undoLast = () => {
    if (!undo) return;
    // Only when this Undo is that keep's (keeping an already kept reel makes no new Undo).
    if (lastChoice.current === 'keep' && undo.label === 'Kept') back();
    lastChoice.current = null;
    undo.run();
  };

  const decide = (what: Choice) => {
    const r = reel;
    if (!r || fly || (what === 'implement' && !onImplement)) return;
    lastChoice.current = what;
    setFly(what);
    window.setTimeout(() => {
      if (what === 'keep') {
        onKeep(r);
        setIndex((i) => Math.min(i, queue.length) + 1);
      } else {
        setGone((prev) => new Set(prev).add(r.id));
        if (what === 'discard') onDiscard(r);
        else onImplement?.(r);
      }
      setFly(null);
      setDx(0);
      setDy(0);
    }, FLY_MS);
  };

  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === 'Escape') onClose();
      else if (reel && e.key === 'ArrowLeft') decide('keep');
      else if (reel && e.key === 'ArrowRight') decide('discard');
      else if (reel && onImplement && e.key === 'ArrowUp') decide('implement');
      else if (run && e.key === 'Backspace') back();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onDown = (e: ReactPointerEvent) => {
    if (paused || fly || !reel || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, axis: null };
  };
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.axis) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      if (Math.abs(mx) > Math.abs(my) * 1.3) d.axis = 'x';
      else if (onImplement && my < 0 && -my > Math.abs(mx) * 1.3) d.axis = 'up';
      else {
        drag.current = null;
        return;
      }
      try {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      } catch {
        // No live pointer to capture (it already lifted): the drag still works without it.
      }
    }
    if (d.axis === 'x') setDx(mx);
    else setDy(Math.min(0, my));
  };
  const onUp = (e: ReactPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    // Where the finger lifted, not the last rendered move: a fast flick can end before React draws it.
    if (d?.axis) {
      const moved = d.axis === 'x' ? e.clientX - d.x : d.y - e.clientY;
      const speed = Math.abs(moved) / Math.max(1, e.timeStamp - d.t);
      const far = d.axis === 'x' ? SWIPE_PX : UP_PX;
      const flick = d.axis === 'x' ? FLICK_PX : UP_FLICK_PX;
      if (Math.abs(moved) >= far || (Math.abs(moved) >= flick && speed >= FLICK_SPEED)) {
        if (d.axis === 'up') {
          if (moved > 0) return decide('implement');
        } else return decide(moved < 0 ? 'keep' : 'discard');
      }
    }
    setDx(0);
    setDy(0);
  };
  const onCancel = () => {
    drag.current = null;
    setDx(0);
    setDy(0);
  };

  const transform =
    fly === 'keep'
      ? 'translateX(-130%) rotate(-14deg)'
      : fly === 'discard'
        ? 'translateX(130%) rotate(14deg)'
        : fly === 'implement'
          ? 'translateY(-115%)'
          : dx
            ? `translateX(${dx}px) rotate(${dx / 22}deg)`
            : dy
              ? `translateY(${dy}px)`
              : undefined;
  const pullX = fly === 'keep' ? -SWIPE_PX : fly === 'discard' ? SWIPE_PX : dx;
  const pullUp = fly === 'implement' ? UP_PX : -dy;
  const showing: Choice | null = pullX < -15 ? 'keep' : pullX > 15 ? 'discard' : pullUp > 15 ? 'implement' : null;
  const strength = showing === 'implement' ? Math.min(1, pullUp / UP_PX) : Math.min(1, Math.abs(pullX) / SWIPE_PX);

  const deadline = useMemo(() => (reel ? reelDeadline(reel) : null), [reel]);
  const answers = useMemo(() => (reel ? cardAnswers(reel, deadline) : null), [reel, deadline]);
  const call = reel ? CALL[quickCall(reel)] : null;

  return createPortal(
    // z-[55]: above the phone nav bar (z-50), below the undo bar (z-60) and the delete confirm (z-70).
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Swipe review"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      // Nothing in a card scrolls, so the browser is told not to claim any drag for itself there.
      style={{ touchAction: run ? 'none' : 'pan-y' }}
      className="fixed inset-0 z-[55] flex select-none flex-col bg-black"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-1 pb-2">
          {run ? (
            <button
              onClick={toPicker}
              className="flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-full pr-2 text-[14px] font-semibold text-white/70 hover:text-white"
            >
              <ChevronLeft size={18} /> All kinds
            </button>
          ) : (
            <p className="text-[18px] font-bold text-white">Swipe review</p>
          )}
          {run && undo ? (
            <span className="flex min-w-0 flex-1 justify-center">
              <button
                onClick={undoLast}
                aria-label={`Undo: ${undo.label}`}
                className="flex min-h-9 min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.1] px-3 text-[13px] text-white/80 hover:bg-white/15"
              >
                <Undo2 size={14} className="shrink-0" />
                <span className="truncate">{undo.label}</span>
                <span className="shrink-0 font-bold text-white">Undo</span>
              </button>
            </span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-center text-[13px] text-white/50" aria-live="polite">
              {run ? `${reel ? at + 1 : queue.length}/${queue.length} · ${run.title}` : ''}
            </span>
          )}
          {reel && (
            <>
              <button
                onClick={back}
                disabled={at === 0}
                aria-label="Back one reel"
                title="Back one (Backspace)"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-30"
              >
                <SkipBack size={17} />
              </button>
              <button
                onClick={() => onOpenFull(reel)}
                aria-label="Full review"
                title="Full review"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
              >
                <Maximize2 size={17} />
              </button>
            </>
          )}
          <button onClick={onClose} aria-label="Close swipe review" className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
            <X size={20} />
          </button>
        </div>

        {!run ? (
          <Picker decks={decks} onPick={start} canImplement={!!onImplement} />
        ) : reel && call && answers ? (
          <>
            <div className="relative flex min-h-0 flex-1 flex-col">
              {showing && <Behind choice={showing} strength={strength} />}
              <div
                style={{ transform, transition: fly ? `transform ${FLY_MS}ms ease-in` : dx || dy ? 'none' : 'transform 200ms' }}
                className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/12 bg-[#0b0b0d]"
              >
                {/* A 4:5 window, the shape of Instagram's video in its embed, so its header
                    and footer are clipped and only the video shows. Keyed by reel: moving on
                    unmounts the old embed before the next one mounts. */}
                <div className="flex min-h-0 flex-1 items-center justify-center">
                  {/* Sized from the height first, so on a short screen the window shrinks whole (play button still centred) instead of losing its bottom. */}
                  <div className="relative aspect-[4/5] h-full max-h-[min(425px,calc((100vw-26px)*1.25))] max-w-full">
                    <VideoBox key={reel.id} igUrl={reel.igUrl} mediaOnly className="h-full rounded-none border-0" />
                    <SwipeLayer />
                    <span className={`pointer-events-none absolute left-2.5 top-2.5 z-10 rounded-full px-3.5 py-1.5 text-[15px] font-black uppercase tracking-wide shadow-lg ${call.className}`}>
                      {call.label}
                    </span>
                    {deadline && (
                      <span
                        className={`pointer-events-none absolute right-2.5 top-2.5 z-10 max-w-[48%] truncate rounded-full px-3 py-1.5 text-[13px] font-bold shadow-lg ${
                          deadline.ended ? 'bg-white/85 text-black' : deadline.daysLeft <= 7 ? 'bg-red-500 text-white' : 'bg-sky-500 text-white'
                        }`}
                      >
                        {deadline.ended ? '⌛ ' : '⏰ '}
                        {deadline.label}
                      </span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 space-y-1.5 px-4 pb-3 pt-2.5">
                  <p className="line-clamp-2 text-[16px] font-semibold leading-snug text-white">{headlineOf(reel)}</p>
                  {answers.why && <Answer label={answers.whyLabel} text={answers.why} />}
                  {answers.use && <Answer label="How to use it" text={answers.use} />}
                  <p className="line-clamp-2 text-[14px] leading-snug text-white/70">
                    <span className="font-semibold text-white">Do it now? </span>
                    <span className={`font-bold ${NOW_TONE[answers.now.call]}`}>{answers.now.label}</span>
                    {answers.now.reason && <span>. {answers.now.reason}</span>}
                  </p>
                </div>
              </div>
            </div>

            {/* One button per swipe, in the swipe's own direction. */}
            <div className="flex items-center gap-2 pt-3">
              <button
                onClick={() => decide('keep')}
                title="Keep (← or swipe left)"
                className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 text-[15px] font-bold text-emerald-200 hover:bg-emerald-500/30"
              >
                <ArrowLeft size={17} /> Keep
              </button>
              {onImplement && (
                <button
                  onClick={() => decide('implement')}
                  title="Implement: send it to Muse (↑ or swipe up)"
                  className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-brand-400/50 bg-brand-500/20 text-[15px] font-bold text-brand-300 hover:bg-brand-500/30"
                >
                  <ArrowUp size={17} /> Implement
                </button>
              )}
              <button
                onClick={() => decide('discard')}
                title="Discard (→ or swipe right)"
                className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-red-400/50 bg-red-500/20 text-[15px] font-bold text-red-200 hover:bg-red-500/30"
              >
                Discard <ArrowRight size={17} />
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="text-2xl font-extrabold text-white">{queue.length ? 'Done with this one' : 'Nothing left here'}</p>
            <p className="text-[14px] text-white/55">{run.title}: every reel sorted.</p>
            <div className="flex gap-2">
              {queue.length > 0 && (
                <button onClick={back} className="min-h-11 cursor-pointer rounded-full border border-white/12 px-4 text-[14px] font-semibold text-white/75 hover:text-white">
                  Back
                </button>
              )}
              <button onClick={toPicker} className="min-h-11 cursor-pointer rounded-full border border-brand-400/40 bg-brand-500/20 px-5 text-[14px] font-bold text-brand-300 hover:bg-brand-500/30">
                Pick another kind
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** The colour and label uncovered behind the card while it moves; stronger once letting go will act. */
function Behind({ choice, strength }: { choice: Choice; strength: number }) {
  const b = BEHIND[choice];
  const past = strength >= 1;
  return (
    <div
      aria-hidden="true"
      style={{ opacity: 0.4 + 0.6 * strength }}
      className={`pointer-events-none absolute inset-0 flex rounded-3xl px-4 pb-5 ${b.place} ${past ? b.strong : b.soft}`}
    >
      <span className={`flex flex-col items-center gap-1 font-black uppercase tracking-wide transition-transform ${past ? 'scale-110' : ''} text-[14px]`}>
        <b.Icon size={26} strokeWidth={2.5} />
        {b.label}
      </span>
    </div>
  );
}

function Answer({ label, text }: { label: string; text: string }) {
  return (
    <p className="line-clamp-2 text-[14px] leading-snug text-white/70">
      <span className="font-semibold text-white">{label}: </span>
      {text}
    </p>
  );
}

/** The first screen: every kind of reel there is to swipe, with how many are left in each. */
function Picker({ decks, onPick, canImplement }: { decks: SwipeDecks; onPick: (d: Deck) => void; canImplement: boolean }) {
  const types = decks.types.filter((d) => d.reels.length > 0);
  return (
    <div className="custom-scrollbar -mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-4">
      <p className="text-[15px] leading-snug text-white/65">
        Pick what to go through. Swipe <span className="font-bold text-emerald-300">left to keep</span>, <span className="font-bold text-red-300">right to discard</span>
        {canImplement && (
          <>
            , <span className="font-bold text-brand-300">up to implement</span>
          </>
        )}
        . Tap ▶ on a reel to play it here.
      </p>
      <div className="flex flex-col gap-2">
        {types.map((d) => (
          <DeckRow key={d.id} deck={d} onPick={onPick} accent={d.id === 'ending'} />
        ))}
        {types.length === 0 && <p className="py-6 text-center text-[15px] text-white/55">Nothing left to swipe. Every reel is sorted.</p>}
      </div>
      {decks.groups.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-semibold text-white/50">By group</p>
          <div className="grid grid-cols-2 gap-2">
            {decks.groups.map((d) => (
              <button
                key={d.id}
                onClick={() => onPick(d)}
                className="flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 text-left hover:bg-white/[0.08]"
              >
                <span className="line-clamp-2 text-[14px] font-semibold leading-tight text-white">{d.label}</span>
                <span className="shrink-0 text-[14px] font-bold text-white/60">{d.reels.length}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {decks.kept.reels.length > 0 && <DeckRow deck={decks.kept} onPick={onPick} />}
    </div>
  );
}

function DeckRow({ deck, onPick, accent = false }: { deck: Deck; onPick: (d: Deck) => void; accent?: boolean }) {
  return (
    <button
      onClick={() => onPick(deck)}
      className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition-colors ${
        accent ? 'border-red-400/40 bg-red-500/10 hover:bg-red-500/15' : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold text-white">{deck.label}</span>
        {deck.hint && <span className="block truncate text-[13px] text-white/55">{deck.hint}</span>}
      </span>
      <span className="shrink-0 text-[18px] font-extrabold text-white">{deck.reels.length}</span>
    </button>
  );
}

/**
 * See-through layer over the video that catches swipes, in four pieces around
 * a PLAY_HOLE square in the middle, where Instagram's play button sits, so a
 * tap there still plays or pauses the reel.
 */
function SwipeLayer() {
  const near = `calc(50% - ${PLAY_HOLE / 2}px)`;
  const far = `calc(50% + ${PLAY_HOLE / 2}px)`;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[5]" data-swipe-layer>
      <div className="pointer-events-auto absolute inset-x-0 top-0" style={{ bottom: far }} />
      <div className="pointer-events-auto absolute inset-x-0 bottom-0" style={{ top: far }} />
      <div className="pointer-events-auto absolute left-0" style={{ top: near, height: PLAY_HOLE, right: far }} />
      <div className="pointer-events-auto absolute right-0" style={{ top: near, height: PLAY_HOLE, left: far }} />
    </div>
  );
}
