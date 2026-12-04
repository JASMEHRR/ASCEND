import { useState } from 'react';
import { Loader2, Unplug, CheckCircle2 } from 'lucide-react';
import { useGoogle } from './GoogleContext';

/**
 * Settings, Connections, Google. The main button is the one-time server-side
 * consent (google-oauth-routes.ts): it lasts, so Jarvis can text about events
 * and email even when Ascend is closed. The in-browser link (Calendar planning
 * in this tab) only shows when this deployment has a browser client id; when
 * it does not, nothing about it is shown rather than a setup message meant
 * for the developer.
 */
export default function GoogleSettings() {
  const google = useGoogle();
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async () => {
    setError(null);
    const ok = await google.connect();
    if (!ok) setError('Google did not grant access. Check the popup was not blocked and try again.');
  };

  return (
    <section className="space-y-3">
      <a
        href="/api/google-oauth/start"
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-[15px] font-bold text-black transition-opacity hover:opacity-90"
      >
        <GoogleG /> Connect Google
      </a>
      <p className="text-[13px] leading-relaxed text-white/55">
        Opens Google's own sign-in page. Ascend asks to read your calendar and Gmail, nothing else. You only need to do it once,
        and doing it again is safe. You can remove access any time from your Google account.
      </p>

      {google.configured && (
        <div className="space-y-2 border-t border-white/8 pt-3">
          <p className="text-[13px] font-semibold text-white/70">Calendar planning in this browser</p>
          {google.connected ? (
            <div className="flex items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5">
              <CheckCircle2 size={16} className="shrink-0 text-brand-300" />
              <span className="flex-1 text-[14px] font-semibold text-white/85">Connected</span>
              <button
                type="button"
                onClick={() => google.disconnect()}
                className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-[13px] font-semibold text-white/60 transition-colors hover:text-white"
              >
                <Unplug size={13} /> Disconnect
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={google.connecting}
              className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] text-[14px] font-semibold text-white/85 transition-all hover:bg-white/[0.09] disabled:opacity-50"
            >
              {google.connecting ? <Loader2 size={14} className="animate-spin" /> : <GoogleG />}
              Connect in this browser
            </button>
          )}
          {error && <p className="text-[13px] text-red-300/90">{error}</p>}
        </div>
      )}
    </section>
  );
}

function GoogleG() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.1h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.6z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.8-3c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.9-5l-3.9 3C3.2 21.3 7.3 24 12 24z" />
      <path fill="#FBBC05" d="M5.1 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3l-4-3C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l3.9-3z" />
      <path fill="#EA4335" d="M12 4.7c2.3 0 3.8 1 4.7 1.8l3.4-3.3C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3c1-2.9 3.6-5 6.8-5z" />
    </svg>
  );
}
