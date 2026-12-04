import { Component, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';

/**
 * After a deploy, a tab that was already open still points at the old build's
 * page files, which no longer exist, so opening a page that was not loaded yet
 * failed and React unmounted the whole app: a black screen. A missing page file
 * now reloads the app once (onto the new build); any other page error shows a
 * small card with Reload and Home instead of taking the app down.
 */
const RELOAD_KEY = 'ascend_reloaded_for_update';

export function isStaleBuildError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /dynamically imported module|Importing a module script failed|Failed to fetch|Unable to preload|ChunkLoadError/i.test(msg);
}

/** Reloads at most once a minute, so a page that is truly broken cannot loop. */
export function reloadForUpdate(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* no session storage: reload anyway, the browser will not loop on a working build */
  }
  window.location.reload();
  return true;
}

export class PageBoundary extends Component<{ children: ReactNode; onHome: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[page] render failed:', error);
    if (isStaleBuildError(error)) reloadForUpdate();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex h-full min-h-[260px] w-full items-center justify-center p-4">
        <div className="liquid-glass-panel flex max-w-sm flex-col items-center gap-3 rounded-3xl p-6 text-center">
          <p className="text-[17px] font-bold text-white">This page didn't load</p>
          <p className="text-[14px] text-white/60">Usually that means Ascend was just updated. Reloading fixes it.</p>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-brand-500/25 px-5 text-[14px] font-semibold text-brand-300 hover:bg-brand-500/35"
            >
              <RotateCw size={15} /> Reload
            </button>
            <button
              type="button"
              onClick={this.props.onHome}
              className="min-h-11 cursor-pointer rounded-full border border-white/15 px-5 text-[14px] font-semibold text-white/75 hover:text-white"
            >
              Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
