/**
 * Home: JasMehr's remote for the home Jarvis on his laptop. Ask him anything (type, or the phone
 * keyboard's mic), CCTV with a live picture, lights, learn a person, and mic switches with levels.
 * Works from anywhere: everything goes through Firestore and /api/home, never to the laptop directly.
 */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Loader2, Send, AlertTriangle, Video, VideoOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ASK_MAX, ask, markPresent, setMic, subscribeHome, type HomeState } from './homeClient';

const LIGHTS: [string, string][] = [
  ['On', 'lights on'], ['Off', 'lights off'], ['Ocean', 'ocean mode'],
  ['Aurora', 'aurora mode'], ['Chill', 'chill mode'], ['Music', 'music mode'], ['Clear Claude light', 'clear claude light'],
];
const CAMS: ['both' | 'eyetoy' | 'laptop', string][] = [['both', 'Both'], ['eyetoy', 'EyeToy'], ['laptop', 'Laptop']];
const ONLINE_MS = 30_000;

export default function HomeHub() {
  const { user } = useAuth();
  const toast = useToast();
  const showToast = (message: string) => toast.show({ message, duration: 2500 });
  const uid = user?.uid ?? '';
  const [home, setHome] = useState<HomeState | null>(null);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [sent, setSent] = useState(false);
  const [, tick] = useState(0);
  const [cams, setCams] = useState<{ id: string; at: number } | null>(null);
  const [fx, setFx] = useState<{ on: boolean; at: number } | null>(null);

  useEffect(() => {
    if (!uid) return;
    return subscribeHome(uid, (s) => { setHome(s); setLoaded(true); }, (m) => { setError(m); setLoaded(true); });
  }, [uid]);

  // Tell the laptop someone is looking, so it syncs every second instead of every 12.
  useEffect(() => {
    if (!uid) return;
    const beat = () => { if (!document.hidden) markPresent(uid).catch(() => {}); };
    beat();
    const t = setInterval(beat, 20_000);
    const t2 = setInterval(() => tick((n) => n + 1), 5_000);
    document.addEventListener('visibilitychange', beat);
    return () => { clearInterval(t); clearInterval(t2); document.removeEventListener('visibilitychange', beat); };
  }, [uid]);

  // Until Jarvis confirms (a few seconds), show what was just tapped.
  const fxOn = fx && Date.now() - fx.at < 15_000 ? fx.on : home?.lightFx !== false;
  const camsNow = cams && Date.now() - cams.at < 15_000 ? cams.id : home?.cams ?? 'both';
  const online = !!home && Date.now() - home.updatedAt < ONLINE_MS;

  const send = async (text: string, said?: string) => {
    try {
      await ask(uid, text);
      setSent(true);
      if (said) showToast(said);
    } catch {
      showToast("Couldn't reach Jarvis");
    }
  };

  const onAsk = (e: FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    send(q);
    setQ('');
  };
  const onLearn = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim().slice(0, 30);
    if (!n) return;
    send(`learn this face, name is ${n}`, `Learning ${n}`);
    setName('');
  };

  if (!loaded) return <Note icon={<Loader2 size={16} className="animate-spin text-white/40" />}>Connecting to Jarvis…</Note>;
  if (error) return <Note icon={<AlertTriangle size={16} className="text-amber-400" />}>{error}</Note>;

  const reply = home?.text || (sent ? 'Jarvis is thinking…' : 'Tip: tap the mic on your phone keyboard to speak.');
  const input = 'min-h-11 min-w-0 flex-1 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[16px] text-white placeholder:text-white/35 outline-none focus:border-brand-400/50 md:text-[14px]';
  const btn = 'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-[14px] font-semibold text-white/85 transition-colors hover:border-brand-400/50 hover:text-white';
  const primary = 'flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-brand-500 px-4 text-[14px] font-bold text-white hover:bg-brand-400';

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pb-8">
      <div className="flex items-center gap-2 px-1 text-[13px] text-white/60">
        <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-white/25'}`} />
        {online ? `Jarvis is on${home?.state && home.state !== 'idle' ? ` · ${home.state}` : ''}` : 'Jarvis is off (the laptop is asleep or Jarvis is closed)'}
      </div>
      {online && home?.phoneLink && (
        <a href={home.phoneLink} target="_blank" rel="noopener noreferrer" className={btn}>
          Open phone page (talk into the room)
        </a>
      )}

      <Card title="Ask Jarvis">
        <form className="flex gap-2" onSubmit={onAsk}>
          <input className={input} value={q} onChange={(e) => setQ(e.target.value)} maxLength={ASK_MAX}
            placeholder="Type, or tap the keyboard mic" enterKeyHint="send" aria-label="Ask Jarvis" />
          <button type="submit" className={primary} aria-label="Send"><Send size={16} /></button>
        </form>
        <p className="text-[14px] leading-snug text-white/70" aria-live="polite">{reply}</p>
      </Card>

      <Card title="Security">
        <button type="button" className={btn} onClick={() => send(home?.cctv ? 'stop watching' : 'watch the room', home?.cctv ? 'CCTV stopping' : 'CCTV starting')}>
          {home?.cctv ? <><VideoOff size={16} /> Stop CCTV</> : <><Video size={16} /> Start CCTV</>}
        </button>
        <div>
          <p className="mb-2 text-[13px] text-white/50">Cameras (used the next time CCTV starts)</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="CCTV cameras">
            {CAMS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={camsNow === id}
                onClick={() => { setCams({ id, at: Date.now() }); send(`cctv cameras ${id}`, `CCTV: ${label}`); }}
                className={`${btn} ${camsNow === id ? 'border-brand-400! bg-brand-500! text-white!' : ''}`}>{label}</button>
            ))}
          </div>
        </div>
        {home?.cctv && home.feed && (
          <figure className="overflow-hidden rounded-xl border border-white/10 bg-black">
            <img src={home.feed} alt="Live CCTV view" className="block aspect-[4/3] w-full object-cover" />
            <figcaption className="flex justify-between bg-white/[0.03] px-3 py-2 text-[12px] text-white/55">
              <span>{home.caption || 'CCTV'}</span><span className="text-rose-300">● Live</span>
            </figcaption>
          </figure>
        )}
      </Card>

      <Card title="Lights">
        <div className="grid grid-cols-3 gap-2">
          {LIGHTS.map(([label, cmd]) => (
            <button key={cmd} type="button" className={btn} onClick={() => send(cmd, label)}>{label}</button>
          ))}
        </div>
        <div className="grid grid-cols-[1fr_auto] items-center gap-3">
          <span className="text-[14px] font-semibold text-white/85">Light effects
            <span className="block text-[12px] font-normal text-white/50">Claude Code blinks and the flicker while Jarvis talks</span></span>
          <Switch on={fxOn} label="Light effects" onClick={() => { const on = !fxOn; setFx({ on, at: Date.now() }); send(`light effects ${on ? 'on' : 'off'}`, on ? 'Light effects on' : 'Light effects off'); }} />
        </div>
      </Card>

      <Card title="Learn a person">
        <form className="flex gap-2" onSubmit={onLearn}>
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} maxLength={30}
            placeholder="Their name" autoComplete="off" aria-label="Their name" />
          <button type="submit" className={primary}>Learn</button>
        </form>
        <p className="text-[13px] text-white/50">They look at a camera and slowly turn their head for about 15 seconds.</p>
      </Card>

      <Card title="Microphones">
        {!home?.mics?.length && <p className="text-[13px] text-white/50">Shows up when Jarvis is on.</p>}
        {home?.mics?.map((m) => (
          <div key={m.name} className={`grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 ${m.on ? '' : 'opacity-50'}`}>
            <span className="truncate text-[14px] font-semibold text-white/85">{m.name}</span>
            <Switch on={m.on} label={`Use ${m.name}`} onClick={() => setMic(uid, m.name, !m.on).catch(() => showToast("Couldn't reach Jarvis"))} />
            <span className="col-span-2 h-2 overflow-hidden rounded bg-white/[0.08]">
              <span className="block h-full bg-brand-400 transition-[width] duration-150" style={{ width: `${Math.round(m.level * 100)}%` }} />
            </span>
          </div>
        ))}
      </Card>
    </div>
  );
}

function Switch({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick}
      className={`relative h-8 w-14 shrink-0 cursor-pointer rounded-full border transition-colors ${on ? 'border-brand-400 bg-brand-500' : 'border-white/15 bg-white/[0.06]'}`}>
      <span className={`absolute left-[3px] top-[3px] h-6 w-6 rounded-full bg-white transition-transform ${on ? 'translate-x-6' : ''}`} />
    </button>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <h2 className="font-mono text-[12px] font-bold uppercase tracking-widest text-white/60">{title}</h2>
      {children}
    </section>
  );
}

function Note({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[13px] text-white/55">
      <span className="mt-0.5 shrink-0">{icon}</span><div>{children}</div>
    </div>
  );
}
