/**
 * Swipe Review: one reel at a time, full screen, for fast triage from the
 * phone. Main points first (headline, score, BS, FOR YOU, a short verdict,
 * up to three claims), then the reel playing in-page, then Keep / Archive /
 * Remove / Open full review.
 *
 * Swipe left = next, right = previous (touch); → / ← on a keyboard, plus
 * A archive, Delete remove (asks first), Esc exit. Moving between cards writes
 * nothing; Archive and Remove use the page's own write paths. Works only off
 * the reels the page already holds: no reads of its own. Only the current
 * card's Instagram embed is ever mounted.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Archive, Check, ChevronLeft, ChevronRight, Maximize2, Trash2, X } from 'lucide-react';
import { firstSentences, headlineOf } from './logic';
import type { ClaimStatus, Reel } from './types';
import { BsBadge, ScoreBadge, VideoBox } from './ReelsHub';

/** How far a horizontal drag must go to change cards. */
const SWIPE_PX = 50;

const CLAIM_DOT: Record<ClaimStatus, string> = {
  confirmed: 'bg-emerald-400',
  disputed: 'bg-red-400',
  unverified: 'bg-white/35',
};

const formatShared = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '';

export function SwipeReview({
  reels,
  paused,
  onClose,
  onArchive,
  onRemove,
  onOpenFull,
}: {
  /** The queue, live: archived or deleted reels have already dropped out. */
  reels: Reel[];
  /** True while a confirm dialog is open over the flow (keys and swipes pause). */
  paused: boolean;
  onClose: () => void;
  onArchive: (r: Reel) => void;
  onRemove: (r: Reel) => void;
  onOpenFull: (r: Reel) => void;
}) {
  const [index, setIndex] = useState(0);
  const at = Math.min(index, reels.length); // reels.length = the end card
  const reel = reels[at] ?? null;
  const bodyRef = useRef<HTMLDivElement>(null);

  const go = (by: -1 | 1) => setIndex((i) => Math.max(0, Math.min(Math.min(i, reels.length) + by, reels.length)));

  // Each card starts at the top of its points panel.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [reel?.id]);

  // Keys: same mapping as touch (← previous, → next), plus A / Delete / Esc.
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') onClose();
      else if (reel && (e.key === 'a' || e.key === 'A')) onArchive(reel);
      else if (reel && (e.key === 'Delete' || e.key === 'Backspace')) onRemove(reel);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Touch swipe. The card is touch-action: pan-y, so the browser keeps vertical
  // scrolling of the points panel to itself; a drag only counts as a swipe once
  // it is clearly sideways (|dx| > 1.3 x |dy| after 10px). A browser-started
  // scroll fires pointercancel, which drops the gesture.
  const [dx, setDx] = useState(0);
  const drag = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
  const onDown = (e: ReactPointerEvent) => {
    if (paused || e.pointerType === 'mouse') return;
    drag.current = { x: e.clientX, y: e.clientY, horizontal: false };
  };
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.horizontal) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      if (Math.abs(mx) <= Math.abs(my) * 1.3) {
        drag.current = null; // vertical: leave it to the scroll
        return;
      }
      d.horizontal = true;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    setDx(mx);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.horizontal) {
      if (dx <= -SWIPE_PX) go(1);
      else if (dx >= SWIPE_PX) go(-1);
    }
    setDx(0);
  };
  const onCancel = () => {
    drag.current = null;
    setDx(0);
  };

  const btn = 'flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border py-2.5 text-[12px] font-bold';

  return createPortal(
    // z-[55]: above the phone nav bar (z-50), below the undo bar (z-60) and the delete confirm (z-70).
    <div role="dialog" aria-modal="true" aria-label="Swipe review" className="fixed inset-0 z-[55] flex flex-col bg-app">
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {/* Header */}
        <div className="flex items-center gap-2 pb-2">
          <span className="font-mono text-[13px] font-bold text-white" aria-live="polite">
            {reel ? `${at + 1} / ${reels.length}` : `${reels.length} / ${reels.length}`}
          </span>
          <span className="min-w-0 flex-1 truncate text-[12.5px] text-white/50">
            {reel?.bucket ?? ''}
            {reel?.subcat ? ` › ${reel.subcat}` : ''}
          </span>
          <button onClick={() => go(-1)} disabled={at === 0} aria-label="Previous reel" className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 text-white/70 hover:text-white disabled:opacity-30 sm:flex">
            <ChevronLeft size={16} />
          </button>
          <button onClick={() => go(1)} disabled={!reel} aria-label="Next reel" className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 text-white/70 hover:text-white disabled:opacity-30 sm:flex">
            <ChevronRight size={16} />
          </button>
          <button onClick={onClose} aria-label="Close swipe review" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 text-white/70 hover:bg-white/10 hover:text-white">
            <X size={17} />
          </button>
        </div>

        {reel ? (
          <>
            {/* The card: points first, then the reel. Swipe sideways anywhere outside the video. */}
            <div
              ref={bodyRef}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
              style={{ touchAction: 'pan-y', transform: dx ? `translateX(${dx}px)` : undefined }}
              className={`min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-white/[0.03] custom-scrollbar ${dx ? '' : 'transition-transform duration-200'}`}
            >
              <section aria-label="Main points" className="flex flex-col gap-3 p-4">
                <p className="text-[19px] font-black uppercase leading-[1.18] tracking-[0.03em] text-white sm:text-[22px]">{headlineOf(reel)}</p>
                <div className="flex items-center gap-2">
                  <ScoreBadge score={reel.score} size="lg" />
                  <span className="text-[12.5px] font-semibold text-white/45">{reel.score === null ? 'Not rated yet' : `${reel.score} / 10`}</span>
                  {reel.isBS && <BsBadge />}
                </div>
                {reel.forYou && (
                  <div>
                    <p className="text-[11.5px] font-black uppercase tracking-[0.14em] text-brand-300">For you</p>
                    <p className="mt-0.5 text-[15px] leading-relaxed text-white/90">{reel.forYou}</p>
                  </div>
                )}
                {reel.verdict && (
                  <div>
                    <p className="text-[11.5px] font-black uppercase tracking-[0.14em] text-white/45">Verdict</p>
                    <p className="mt-0.5 text-[14px] leading-relaxed text-white/75">{firstSentences(reel.verdict, 3)}</p>
                  </div>
                )}
                {reel.claims.length > 0 && (
                  <ul className="flex flex-col gap-1.5">
                    {reel.claims.slice(0, 3).map((c, i) => (
                      <li key={i} className="flex items-start gap-2 text-[13px] leading-snug text-white/75">
                        <span title={c.status} aria-label={c.status} className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${CLAIM_DOT[c.status]}`} />
                        <span>
                          {c.claim} <span className="text-[11.5px] font-bold uppercase tracking-wide text-white/40">{c.status}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-[12.5px] text-white/45">
                  {[reel.author, formatShared(reel.sharedAt)].filter(Boolean).join(' · ')}
                </p>
              </section>
              <div className="px-4 pb-4">
                {/* Keyed by reel: moving on unmounts the old embed before the next one mounts. */}
                <VideoBox key={reel.id} igUrl={reel.igUrl} className="h-[min(640px,70dvh)]" />
              </div>
            </div>

            {/* Actions: always visible, at the thumb. */}
            <div className="grid grid-cols-4 gap-2 pt-2.5">
              <button onClick={() => go(1)} className={`${btn} border-white/12 bg-white/[0.05] text-white/85 hover:text-white`}>
                <Check size={17} /> Keep
              </button>
              <button onClick={() => onArchive(reel)} className={`${btn} border-white/12 bg-white/[0.05] text-white/85 hover:text-white`}>
                <Archive size={17} /> Archive
              </button>
              <button onClick={() => onRemove(reel)} className={`${btn} border-red-400/45 bg-red-500/20 text-red-100 hover:bg-red-500/30`}>
                <Trash2 size={17} /> Remove
              </button>
              <button onClick={() => onOpenFull(reel)} className={`${btn} border-brand-400/40 bg-brand-500/15 text-brand-300 hover:bg-brand-500/25`}>
                <Maximize2 size={17} /> Full review
              </button>
            </div>
            <p className="hidden pt-2 text-center text-[12px] text-white/35 sm:block">← → move · A archive · Del remove · Esc exit</p>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <p className="text-2xl font-extrabold text-white">You're caught up</p>
            <p className="text-[13px] text-white/50">{reels.length ? 'That was the last reel in this list.' : 'Nothing left in this list.'}</p>
            <div className="flex gap-2">
              {reels.length > 0 && (
                <button onClick={() => go(-1)} className="cursor-pointer rounded-full border border-white/12 px-4 py-2.5 text-[13px] font-semibold text-white/75 hover:text-white">
                  Back
                </button>
              )}
              <button onClick={onClose} className="cursor-pointer rounded-full border border-brand-400/40 bg-brand-500/20 px-5 py-2.5 text-[13px] font-bold text-brand-300 hover:bg-brand-500/30">
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
