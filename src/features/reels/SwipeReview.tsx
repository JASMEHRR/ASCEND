/**
 * Swipe Review, Tinder style: one reel per card, the reel itself filling the
 * card, and just two things on it: a big call on the front (DO ASAP / WORTH IT
 * / CRAP, from quickCall) and the one-line headline. Everything else stays in
 * Full review.
 *
 * Swipe left = next, right = previous; the card flies off. Keys: → / ←,
 * A archive, Delete remove (asks first), Esc exit. Moving between cards
 * writes nothing; Archive and Remove use the page's own write paths. Works
 * only off the reels the page already holds, and only the current card's
 * Instagram embed is ever mounted.
 */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Archive, ChevronLeft, ChevronRight, Maximize2, Trash2, X } from 'lucide-react';
import { headlineOf, quickCall, type QuickCall } from './logic';
import type { Reel } from './types';
import { VideoBox } from './ReelsHub';

/** How far a sideways drag must go to change cards. */
const SWIPE_PX = 50;
const FLY_MS = 200;

const CALL: Record<QuickCall, { label: string; className: string }> = {
  asap: { label: '🔥 Do ASAP', className: 'bg-emerald-500 text-white' },
  worth: { label: '👍 Worth it', className: 'bg-amber-400 text-black' },
  crap: { label: '💩 Crap', className: 'bg-red-500 text-white' },
  unrated: { label: 'Not rated yet', className: 'bg-white/85 text-black' },
};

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

  const go = (by: -1 | 1) => setIndex((i) => Math.max(0, Math.min(Math.min(i, reels.length) + by, reels.length)));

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

  // Touch swipe on the card (the video itself keeps its own touches, so swipe
  // on the tag or the line under it). Only clearly sideways drags count
  // (|dx| > 1.3 x |dy| after 10px); past SWIPE_PX the card flies off and the
  // next (or previous) one comes in.
  const [dx, setDx] = useState(0);
  const [fly, setFly] = useState<-1 | 1 | null>(null);
  const drag = useRef<{ x: number; y: number; horizontal: boolean } | null>(null);
  const onDown = (e: ReactPointerEvent) => {
    if (paused || fly || e.pointerType === 'mouse') return;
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
        drag.current = null;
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
    if (d?.horizontal && Math.abs(dx) >= SWIPE_PX) {
      const dir = dx < 0 ? -1 : 1;
      if (dir === 1 && at === 0) return setDx(0); // nothing before the first card
      setFly(dir);
      window.setTimeout(() => {
        go(dir === -1 ? 1 : -1); // swipe left = next, right = previous
        setFly(null);
        setDx(0);
      }, FLY_MS);
      return;
    }
    setDx(0);
  };
  const onCancel = () => {
    drag.current = null;
    setDx(0);
  };

  const transform = fly ? `translateX(${fly * 130}%) rotate(${fly * 14}deg)` : dx ? `translateX(${dx}px) rotate(${dx / 22}deg)` : undefined;
  const call = reel ? CALL[quickCall(reel)] : null;
  const iconBtn = 'flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border transition-colors disabled:opacity-30';

  return createPortal(
    // z-[55]: above the phone nav bar (z-50), below the undo bar (z-60) and the delete confirm (z-70).
    <div role="dialog" aria-modal="true" aria-label="Swipe review" className="fixed inset-0 z-[55] flex flex-col bg-black">
      <div className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center gap-2 pb-2">
          <span className="font-mono text-[13px] font-bold text-white/70" aria-live="polite">
            {reel ? `${at + 1} / ${reels.length}` : `${reels.length} / ${reels.length}`}
          </span>
          <span className="flex-1" />
          <button onClick={onClose} aria-label="Close swipe review" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
            <X size={18} />
          </button>
        </div>

        {reel && call ? (
          <>
            {/* The card: the reel, the call on its front, one line under it. */}
            <div
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
              style={{ touchAction: 'pan-y', transform, transition: fly ? `transform ${FLY_MS}ms ease-in` : dx ? 'none' : 'transform 200ms' }}
              className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-white/12 bg-white/[0.04]"
            >
              <span
                className={`pointer-events-none absolute left-3 top-3 z-10 rounded-full px-4 py-2 text-[17px] font-black uppercase tracking-wide shadow-lg ${call.className}`}
              >
                {call.label}
              </span>
              {/* A 4:5 window, the shape of Instagram's video in its embed, so its header
                  and footer are clipped and only the video shows. Keyed by reel: moving on
                  unmounts the old embed before the next one mounts. */}
              <div className="flex min-h-0 flex-1 items-center justify-center">
                <div className="aspect-[4/5] max-h-full w-full max-w-[360px]">
                  <VideoBox key={reel.id} igUrl={reel.igUrl} mediaOnly className="h-full rounded-none border-0" />
                </div>
              </div>
              {/* Padding on the wrapper: on the clamped line itself it would show the hidden third line. */}
              <div className="shrink-0 px-4 pb-4 pt-3">
                <p className="line-clamp-2 text-[16px] font-semibold leading-snug text-white">{headlineOf(reel)}</p>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3 pt-3">
              <button onClick={() => go(-1)} disabled={at === 0} aria-label="Previous reel" className={`${iconBtn} border-white/15 text-white/70 hover:text-white`}>
                <ChevronLeft size={20} />
              </button>
              <button onClick={() => onArchive(reel)} aria-label="Archive" title="Archive (A)" className={`${iconBtn} border-white/15 text-white/80 hover:text-white`}>
                <Archive size={19} />
              </button>
              <button onClick={() => onRemove(reel)} aria-label="Remove" title="Remove (Delete)" className={`${iconBtn} h-14 w-14 border-red-400/50 bg-red-500/20 text-red-200 hover:bg-red-500/35`}>
                <Trash2 size={21} />
              </button>
              <button onClick={() => onOpenFull(reel)} aria-label="Full review" title="Full review" className={`${iconBtn} border-brand-400/45 text-brand-300 hover:bg-brand-500/15`}>
                <Maximize2 size={18} />
              </button>
              <button onClick={() => go(1)} aria-label="Next reel" className={`${iconBtn} border-white/15 text-white/70 hover:text-white`}>
                <ChevronRight size={20} />
              </button>
            </div>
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
