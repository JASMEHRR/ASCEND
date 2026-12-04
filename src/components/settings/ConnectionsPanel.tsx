import { useState, type ReactNode } from 'react';
import { Bell, BookOpen, ChevronDown, KeyRound, LineChart, Mail, Send } from 'lucide-react';
import TelegramAlertsSettings from '../../features/telegram/TelegramAlertsSettings';
import GoogleSettings from '../../features/google/GoogleSettings';
import RemindersSettings from '../../features/reminders/RemindersSettings';
import ObsidianSettings from '../../features/obsidian/ObsidianSettings';
import KiteSettings from '../../features/kite/KiteSettings';
import LlmKeysSettings from '../../features/llmKeys/LlmKeysSettings';
import { useGoogle } from '../../features/google/GoogleContext';
import { useObsidian } from '../../features/obsidian/ObsidianContext';
import { useRemindersContext } from '../../features/reminders/RemindersContext';
import { useKite } from '../../features/kite/KiteContext';

type Tone = 'on' | 'off' | 'neutral';

/**
 * Settings, Connections: one card per outside service. Closed, a card says in
 * one sentence what the service does for you and whether it is on; opened, it
 * shows that service's own controls. One card open at a time.
 */
export function ConnectionsPanel({ stocksOn }: { stocksOn: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const google = useGoogle();
  const obsidian = useObsidian();
  const reminders = useRemindersContext();
  const kite = useKite();

  const card = (id: string, props: Omit<CardProps, 'open' | 'onToggle'>) => (
    <ConnectionCard key={id} {...props} open={open === id} onToggle={() => setOpen((cur) => (cur === id ? null : id))} />
  );

  return (
    <section className="space-y-3">
      <p className="text-[14px] leading-relaxed text-white/60">
        Everything here is optional. Ascend works without any of it; each one adds something Jarvis can do for you.
      </p>
      {card('telegram', {
        icon: Send,
        name: 'Telegram texts',
        what: 'Jarvis texts you: before each class, when important email lands, and habit check-ins.',
        children: <TelegramAlertsSettings />,
      })}
      {card('google', {
        icon: Mail,
        name: 'Google: Calendar and Gmail',
        what: 'Lets Jarvis see your calendar and spot important email. Read-only: it can never send email or change events.',
        status: google.connected ? { label: 'Connected', tone: 'on' } : undefined,
        children: <GoogleSettings />,
      })}
      {card('reminders', {
        icon: Bell,
        name: 'Pop-up reminders',
        what: 'Reminders you set show up as notifications on this device.',
        status: reminders.enabled ? { label: 'On', tone: 'on' } : { label: 'Off', tone: 'off' },
        children: <RemindersSettings />,
      })}
      {card('obsidian', {
        icon: BookOpen,
        name: 'Obsidian notes',
        what: 'Lets Jarvis search, read and add to your Obsidian notes. Needs Obsidian open on your computer.',
        status: obsidian.connected ? { label: 'Connected', tone: 'on' } : { label: 'Not set up', tone: 'off' },
        children: <ObsidianSettings />,
      })}
      {stocksOn &&
        card('kite', {
          icon: LineChart,
          name: 'Zerodha',
          what: 'Lets Jarvis read your holdings. Read-only: it can never place an order.',
          status: kite.connected ? { label: 'Connected', tone: 'on' } : { label: 'Not set up', tone: 'off' },
          children: <KiteSettings />,
        })}
      {card('ai', {
        icon: KeyRound,
        name: 'AI keys',
        what: 'Jarvis already works. Add your own free keys only if its replies start failing at busy times.',
        children: <LlmKeysSettings />,
      })}
    </section>
  );
}

interface CardProps {
  icon: typeof Send;
  name: string;
  what: string;
  status?: { label: string; tone: Tone };
  children: ReactNode;
  open: boolean;
  onToggle: () => void;
}

const TONE: Record<Tone, string> = {
  on: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  off: 'bg-white/[0.05] text-white/50 border-white/12',
  neutral: 'bg-white/[0.05] text-white/60 border-white/12',
};

function ConnectionCard({ icon: Icon, name, what, status, children, open, onToggle }: CardProps) {
  return (
    <div className={`overflow-hidden rounded-2xl border transition-colors ${open ? 'border-white/20 bg-white/[0.05]' : 'border-white/10 bg-white/[0.03]'}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full cursor-pointer items-start gap-3 p-4 text-left">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/75">
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[16px] font-bold text-white">{name}</span>
            {status && <span className={`rounded-full border px-2 py-0.5 text-[12px] font-semibold ${TONE[status.tone]}`}>{status.label}</span>}
          </span>
          <span className="mt-1 block text-[14px] leading-snug text-white/60">{what}</span>
        </span>
        <ChevronDown size={18} className={`mt-2 shrink-0 text-white/40 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-white/8 px-4 pb-4 pt-3">{children}</div>}
    </div>
  );
}
