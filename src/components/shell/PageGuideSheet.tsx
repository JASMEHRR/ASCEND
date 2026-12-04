import type { FeatureId } from '../../features/registry';
import { guideFor } from '../../features/guides';
import { Sheet } from './Sheet';

/** The "?" sheet: what this page is for and how to use it, in plain words. */
export function PageGuideSheet({ page, onClose }: { page: FeatureId; onClose: () => void }) {
  const g = guideFor(page);
  return (
    <Sheet
      title={g.title}
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="min-h-12 w-full cursor-pointer rounded-2xl bg-brand-500/25 text-[15px] font-bold text-brand-300 hover:bg-brand-500/35"
        >
          Got it
        </button>
      }
    >
      <p className="text-[16px] leading-relaxed text-white/90">{g.what}</p>
      <div>
        <p className="pb-2 text-[13px] font-semibold text-white/50">How to use it</p>
        <ol className="flex flex-col gap-2.5">
          {g.steps.map((s, i) => (
            <li key={s} className="flex gap-3 text-[15px] leading-snug text-white/80">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[12px] font-bold text-white/70">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      </div>
      {g.source && <p className="text-[13px] text-white/50">{g.source}</p>}
    </Sheet>
  );
}
