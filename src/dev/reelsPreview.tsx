/**
 * DEV ONLY: the real Reels page on sample data, with no sign-in and no
 * Firestore writes, so its interactions (Swipe Review gestures, keys, queue
 * order, end card) can be checked locally. Served by the dev server at
 * /reels-preview.html; Vite's production build only bundles index.html, so
 * this never ships.
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { ReelsView } from '../features/reels/ReelsHub';
import { normalizeReel } from '../features/reels/logic';
import type { Reel } from '../features/reels/types';
import '../index.css';

if (!import.meta.env.DEV) throw new Error('reels-preview is a dev-only page');

const day = (n: number) => new Date(Date.UTC(2026, 10, 20 + n, 6)).toISOString();
const claims = [
  { claim: 'It is free', status: 'confirmed', evidence: 'MIT licence.' },
  { claim: 'Works on Windows', status: 'disputed', evidence: 'Beta only.' },
  { claim: 'Used by thousands', status: 'unverified', evidence: 'No source.' },
  { claim: 'A fourth claim that must not show', status: 'confirmed', evidence: '' },
];
const SAMPLE: Reel[] = [
  ['p1', 'Opportunities', 'Internships India', 1, 7, false, ['internship']],
  ['p2', 'Opportunities', 'Fellowships', 2, 8, false, ['fellowship', 'zz-two']],
  ['p3', 'Deals & Shopping', 'Amazon sales', 3, 3, true, ['deals']],
  ['p4', 'Opportunities', 'Internships India', 4, 6, false, ['internship', 'zz-two']],
  ['p5', 'Entertainment & Explainers', 'Anime', 5, 5, false, ['anime']],
  ['p6', 'Opportunities', 'Job-search tools', 6, 9, false, ['jobs']],
].map(([id, bucket, subcat, d, score, isBS, tags]) =>
  normalizeReel(id as string, {
    title: `Sample reel ${id}`,
    author: '@sample',
    bucket,
    subcat,
    sharedAt: day(d as number),
    score,
    isBS,
    tags,
    oneLine: `Sample headline for ${id}: what this reel is about.`,
    forYou: `YES: sample FOR YOU text for ${id}. `.repeat(6),
    verdict: 'First sentence of the verdict. Second one costs $8.79/mo. Third sentence closes it. FOURTH SENTENCE MUST NOT SHOW.',
    claims,
    igUrl: id === 'p6' ? 'https://www.instagram.com/reel/DgPpZYGhchu/' : '',
    status: 'ready',
  }),
);

function Preview() {
  const [items, setItems] = useState<Reel[]>(SAMPLE);
  const patch = (id: string, f: (r: Reel) => Reel | null) =>
    setItems((list) => list.flatMap((r) => (r.id === id ? (f(r) ? [f(r) as Reel] : []) : [r])));
  // Exposed so a test can read what the page "wrote".
  (window as unknown as { __reels: Reel[] }).__reels = items;
  return (
    <div className="min-h-dvh bg-app p-4 text-white">
      <ReelsView
        items={items}
        loadError={null}
        setArchived={async (id, archived) => patch(id, (r) => ({ ...r, archived }))}
        remove={async (id) => patch(id, () => null)}
      />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <Preview />
      </ToastProvider>
    </ThemeProvider>
  </StrictMode>,
);
