import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

/**
 * The first-run tour: a few short cards, each lighting up the part of the
 * screen it talks about. Shown once per browser (TOUR_KEY), again any time
 * from More, Show me around (phone) or the "?" sheet's tour link.
 */
export const TOUR_KEY = 'ascend_tour_v1';

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return true; // no storage: never force the tour on every load
  }
}

interface Step {
  /**
   * What to light up: CSS selectors tried in order, split by "|", first visible
   * match wins. The step is skipped if nothing visible matches.
   */
  target?: string;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    title: 'Welcome to Ascend',
    body: 'Your day, your pages and your assistant in one place. Here is the 30-second tour.',
  },
  {
    target: '[data-tour="bar"]|[data-tour="sidebar"]',
    title: 'Your pages',
    body: 'Switch pages here. Home is your day at a glance.',
  },
  {
    target: '[data-tour="jarvis"]|[data-tour="jarvis-console"]',
    title: 'Jarvis, your assistant',
    body: 'Ask it to plan your day, add a task or open a page. Type or talk.',
  },
  {
    target: '[data-tour="more"]',
    title: 'More',
    body: 'Every other page lives here, with Settings, this tour and sign out.',
  },
  {
    target: '[data-tour="help"]',
    title: 'Stuck? Tap ?',
    body: 'Every page has a ? that says what it is for and how to use it.',
  },
  {
    title: 'Connections are optional',
    body: 'Google, Telegram and the rest live in Settings, Connections. Each says what it does, and connects with one button.',
  },
];

function visibleRect(selectors: string): DOMRect | null {
  for (const selector of selectors.split('|')) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return r;
    }
  }
  return null;
}

export function Walkthrough({ onDone }: { onDone: () => void }) {
  // Steps whose target is not on screen (More on a desktop) are left out.
  const steps = useMemo(() => STEPS.filter((s) => !s.target || visibleRect(s.target)), []);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;

  useLayoutEffect(() => {
    const measure = () => setRect(step.target ? visibleRect(step.target) : null);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);

  const finish = () => {
    try {
      localStorage.setItem(TOUR_KEY, '1');
    } catch {
      /* not remembered; it shows again next visit */
    }
    onDone();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') (last ? finish() : setI((n) => n + 1));
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The card sits on the far side of the lit-up target, or in the middle when there is none.
  const pad = 8;
  const cardStyle = placeCard(rect, pad);

  return createPortal(
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Tour">
      {/* Catches taps so nothing behind the tour reacts. */}
      <div className="absolute inset-0" style={{ background: rect ? 'transparent' : 'rgba(0,0,0,0.72)' }} />
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-[1.75rem] ring-2 ring-brand-400/80 transition-all duration-300"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.72)',
          }}
        />
      )}
      <div className="absolute mx-auto max-w-sm" style={cardStyle}>
        <div className="rounded-3xl border border-white/12 bg-app p-5 shadow-2xl">
          <p className="text-[12px] font-semibold text-brand-300">
            {i + 1} of {steps.length}
          </p>
          <p className="pt-1 text-[19px] font-bold text-white">{step.title}</p>
          <p className="pt-1.5 text-[15px] leading-relaxed text-white/75">{step.body}</p>
          <div className="flex items-center gap-2 pt-4">
            {!last && (
              <button type="button" onClick={finish} className="min-h-11 cursor-pointer px-2 text-[14px] font-semibold text-white/50 hover:text-white">
                Skip
              </button>
            )}
            <span className="flex-1" />
            {i > 0 && (
              <button
                type="button"
                onClick={() => setI((n) => n - 1)}
                className="min-h-11 cursor-pointer rounded-full border border-white/15 px-4 text-[14px] font-semibold text-white/75 hover:text-white"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => (last ? finish() : setI((n) => n + 1))}
              className="min-h-11 cursor-pointer rounded-full bg-brand-500 px-5 text-[14px] font-bold text-white hover:bg-brand-400"
            >
              {last ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Where the card goes: below the lit-up target if it fits, else above it,
 * else (a tall target such as the desktop sidebar) beside it, vertically
 * centred. With no target, in the middle of the screen.
 */
function placeCard(rect: DOMRect | null, pad: number): CSSProperties {
  const CARD_H = 240;
  const gap = pad + 12;
  const sides: CSSProperties = { left: 16, right: 16 };
  if (!rect) return { ...sides, top: '50%', transform: 'translateY(-50%)' };
  const below = window.innerHeight - rect.bottom - gap;
  const above = rect.top - gap;
  if (below >= CARD_H && (below >= above || above < CARD_H)) return { ...sides, top: rect.bottom + gap };
  if (above >= CARD_H) return { ...sides, bottom: window.innerHeight - rect.top + gap };
  const besideLeft = rect.right + gap;
  if (window.innerWidth - besideLeft >= 360) return { left: besideLeft, width: 384, maxWidth: `calc(100vw - ${besideLeft + 16}px)`, top: '50%', transform: 'translateY(-50%)', marginLeft: 0 };
  return { ...sides, top: '50%', transform: 'translateY(-50%)' };
}
