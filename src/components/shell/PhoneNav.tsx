import { useState } from 'react';
import { Compass, LayoutGrid, LogOut, Sliders } from 'lucide-react';
import type { FeatureId, FeatureModule } from '../../features/registry';
import { guideFor } from '../../features/guides';
import { useJarvis } from '../../features/jarvis/engine/JarvisProvider';
import JarvisOrb, { useOrbState } from '../../features/jarvis/ui/JarvisOrb';
import { Sheet } from './Sheet';

/**
 * The phone's bottom bar: five labelled slots and nothing else. Home, two
 * pages, Jarvis raised in the middle, then More, which holds every other page
 * plus Settings, the tour and sign out. Replaces the old bar of up to ten
 * unlabelled icons around a Settings disc.
 */
export function PhoneNav({
  bar,
  more,
  view,
  onSelect,
  onSettings,
  onTour,
  onSignOut,
}: {
  /** Home first, then up to two more pages. */
  bar: FeatureModule[];
  /** Every other page, shown in the More sheet. */
  more: FeatureModule[];
  view: FeatureId;
  onSelect: (id: FeatureId) => void;
  onSettings: () => void;
  onTour: () => void;
  onSignOut: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const { toggle } = useJarvis();
  const orbState = useOrbState();
  const inMore = more.some((m) => m.id === view);

  // On Home, Jarvis is the page itself, so the button goes to its input box
  // instead of opening a second Jarvis on top.
  const openJarvis = () => {
    if (view === 'dashboard') {
      const input = document.querySelector<HTMLInputElement>('[data-jarvis-input]');
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      input?.focus();
      return;
    }
    toggle();
  };

  const left = bar.slice(0, 2);
  const right = bar.slice(2, 3);
  const close = () => setMoreOpen(false);

  return (
    <>
      <nav
        data-tour="bar"
        aria-label="Primary"
        className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-50 flex items-center rounded-[2rem] border border-white/12 bg-app/90 px-1.5 py-1.5 shadow-lg backdrop-blur-md md:hidden"
      >
        <div className="flex min-w-0 flex-1">
          {left.map((m) => (
            <Slot key={m.id} label={guideFor(m.id).title} icon={m.icon} active={view === m.id} onClick={() => onSelect(m.id)} />
          ))}
        </div>
        <button
          type="button"
          data-tour="jarvis"
          onClick={openJarvis}
          aria-label="Ask Jarvis"
          className="mx-1 flex w-16 shrink-0 -translate-y-3 cursor-pointer flex-col items-center gap-0.5"
        >
          <span className="rounded-full shadow-lg shadow-black/50 ring-4 ring-app">
            <JarvisOrb state={orbState} size={48} />
          </span>
          <span className="text-[11px] font-semibold text-white/70">Jarvis</span>
        </button>
        <div className="flex min-w-0 flex-1">
          {right.map((m) => (
            <Slot key={m.id} label={guideFor(m.id).title} icon={m.icon} active={view === m.id} onClick={() => onSelect(m.id)} />
          ))}
          <Slot label="More" icon={LayoutGrid} active={inMore || moreOpen} onClick={() => setMoreOpen(true)} tour="more" />
        </div>
      </nav>

      {moreOpen && (
        <Sheet title="More" onClose={close}>
          {more.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5">
              {more.map((m) => {
                const Icon = m.icon;
                const g = guideFor(m.id);
                const active = view === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelect(m.id);
                      close();
                    }}
                    className={`flex min-h-[96px] cursor-pointer flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition-colors ${
                      active ? 'border-brand-400/50 bg-brand-500/15' : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
                    }`}
                  >
                    <Icon size={20} className={active ? 'text-brand-300' : 'text-white/70'} />
                    <span className="text-[15px] font-bold text-white">{g.title}</span>
                    <span className="line-clamp-2 text-[12px] leading-snug text-white/55">{g.what}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-white/10">
            <Row icon={Sliders} label="Settings" hint="Pages, Jarvis, look, connections" onClick={() => { close(); onSettings(); }} />
            <Row icon={Compass} label="Show me around" hint="The 30-second tour again" onClick={() => { close(); onTour(); }} />
            <Row icon={LogOut} label="Sign out" onClick={() => { close(); onSignOut(); }} />
          </div>
        </Sheet>
      )}
    </>
  );
}

function Slot({
  label,
  icon: Icon,
  active,
  onClick,
  tour,
}: {
  label: string;
  icon: FeatureModule['icon'];
  active: boolean;
  onClick: () => void;
  tour?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-tour={tour}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-[52px] min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl transition-colors ${
        active ? 'bg-brand-500/15 text-brand-300' : 'text-white/55 hover:text-white/85'
      }`}
    >
      <Icon size={20} className="shrink-0" />
      <span className="max-w-full truncate px-0.5 text-[11px] font-semibold">{label}</span>
    </button>
  );
}

function Row({ icon: Icon, label, hint, onClick }: { icon: FeatureModule['icon']; label: string; hint?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-white/8 px-4 text-left last:border-b-0 hover:bg-white/[0.05]"
    >
      <Icon size={18} className="shrink-0 text-white/60" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-white">{label}</span>
        {hint && <span className="block truncate text-[12px] text-white/50">{hint}</span>}
      </span>
    </button>
  );
}
