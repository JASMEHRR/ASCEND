/**
 * Reels Library logic tests. Dependency-free:
 *
 *   npx tsx src/features/reels/logic.test.ts
 */
import assert from 'node:assert/strict';
import {
  quickCall,
  deadlineFromText,
  reelDeadline,
  cardAnswers,
  swipeDecks,
  firstSentences,
  implementTask,
  verdictGroups,
  CLAUDE_PURPOSES,
  UNSORTED_LANE,
  claudeLane,
  isClaudeFirst,
  reevalQueue,
  isClaudeReel,
  categoryIndex,
  cleanCatName,
  inSide,
  normalizeCategory,
  normalizeDivisionSides,
  sidesOf,
  sortCategories,
} from './logic';
import { EMPTY_FILTERS, countTabs, divisions, embedUrl, groupBy, headlineOf, topTags, matchesFilters, normalizeReel, safeLink, scoreTone, sortReels } from './logic';
import { SEED_REELS } from './seedReels';

const reels = SEED_REELS.map((s) => normalizeReel(s.id, s.data));

// Normalising bad input never throws and falls back to empty values.
const junk = normalizeReel('x', { bucket: 'Nope', tags: ['MCP', '#mcp', 3], score: 42, claims: [{ claim: 'a', status: 'maybe' }, null], sharedAt: 'bad' });
assert.equal(junk.bucket, null);
assert.deepEqual(junk.tags, ['mcp']);
assert.equal(junk.score, 10);
assert.equal(junk.claims[0].status, 'unverified');
assert.equal(junk.claims.length, 1);
assert.equal(junk.sharedAt, null);
assert.equal(junk.title, '(untitled reel)');

// Firestore Timestamps become ISO strings.
assert.equal(normalizeReel('t', { sharedAt: { toDate: () => new Date('2026-01-02T00:00:00Z') } }).sharedAt, '2026-01-02T00:00:00.000Z');

// Tab counts.
const c = countTabs(reels);
assert.equal(c.all, 4);
assert.equal(c.top, 1);
assert.equal(c.bs, 1);
assert.equal(c['Claude & Coding'], 1);
assert.equal(c['Deals & Shopping'], 0);

// A tag filters across buckets and overrides the tab.
const byTag = reels.filter((r) => matchesFilters(r, { ...EMPTY_FILTERS, tab: 'Opportunities', tag: 'agents' }));
assert.deepEqual(byTag.map((r) => r.id), ['sample-trading-bot']);

// Search reads the verdict text, every word must match.
const found = reels.filter((r) => matchesFilters(r, { ...EMPTY_FILTERS, search: 'funnel' }));
assert.deepEqual(found.map((r) => r.id), ['sample-trading-bot']);
assert.equal(reels.filter((r) => matchesFilters(r, { ...EMPTY_FILTERS, search: 'funnel claude' })).length, 0);

// Sorting.
assert.equal(sortReels(reels, 'newest')[0].id, 'sample-internship-portal');
const byScore = sortReels(reels, 'score');
assert.equal(byScore[0].id, 'sample-claude-mcp-setup');
assert.equal(byScore[byScore.length - 1].score, null);

// Display helpers.
assert.equal(scoreTone(9), 'high');
assert.equal(scoreTone(5), 'mid');
assert.equal(scoreTone(1), 'low');
assert.equal(scoreTone(null), 'none');
assert.equal(safeLink('javascript:alert(1)'), null);
assert.equal(safeLink('https://instagram.com/reel/x'), 'https://instagram.com/reel/x');

// Subcategory sections: biggest first, missing subcat last as Other.
const withSub = [
  normalizeReel('a', { bucket: 'Claude & Coding', subcat: 'Skills', score: 5 }),
  normalizeReel('b', { bucket: 'Claude & Coding', subcat: 'Skills', score: 9 }),
  normalizeReel('c', { bucket: 'Claude & Coding', subcat: '', score: 10 }),
  normalizeReel('d', { bucket: 'Claude & Coding', subcat: 'Prompts', score: 1 }),
];
const groups = groupBy(withSub, (r) => r.subcat, 'score');
assert.deepEqual(groups.map((g) => g.name), ['Skills', 'Prompts', 'Other']);
assert.deepEqual(groups[0].reels.map((r) => r.id), ['b', 'a']);
const cc = divisions(withSub).find((d) => d.bucket === 'Claude & Coding')!;
assert.equal(cc.count, 4);
assert.equal(cc.topScore, 10);
assert.deepEqual(cc.subcats, ['Skills', 'Prompts', 'Other']);
assert.equal(topTags(reels, 1)[0].count, 1);

// Embed links.
assert.equal(embedUrl('https://www.instagram.com/reel/ABC_12-x/?igsh=1'), 'https://www.instagram.com/reel/ABC_12-x/embed/');
assert.equal(embedUrl('https://instagram.com/p/XYZ/'), 'https://www.instagram.com/p/XYZ/embed/');
assert.equal(embedUrl('https://www.instagram.com/someuser/reel/QQ1/'), 'https://www.instagram.com/reel/QQ1/embed/');
assert.equal(embedUrl(''), null);
assert.equal(embedUrl('https://evil.com/reel/ABC/'), null);
assert.equal(embedUrl('https://www.instagram.com/someuser/'), null);

// Links, forYou, archived.
const rich = normalizeReel('r', {
  links: [
    { label: 'Repo', url: 'https://github.com/x/y', paid: false, note: 'Free' },
    { label: 'VPS', url: null, paid: true, note: '$8.79/mo' },
    { note: 'no label or url' },
    'junk',
  ],
  forYou: '  Not for you.  ',
  archived: true,
});
assert.equal(rich.links.length, 2);
assert.equal(rich.links[1].url, null);
assert.equal(rich.links[1].paid, true);
assert.equal(rich.forYou, 'Not for you.');
assert.equal(rich.archived, true);
const bare = normalizeReel('b', {});
assert.deepEqual(bare.links, []);
assert.equal(bare.forYou, '');
assert.equal(bare.archived, false);

// Headline fallback: oneLine, then first sentence of whatItIs, then title.
assert.equal(headlineOf({ oneLine: 'Real tool.', whatItIs: 'A. B.', title: 'T' }), 'Real tool.');
assert.equal(headlineOf({ oneLine: '', whatItIs: 'Costs $8.79/mo. Renews higher.', title: 'T' }), 'Costs $8.79/mo.');
assert.equal(headlineOf({ oneLine: '', whatItIs: 'No full stop here', title: 'T' }), 'No full stop here');
assert.equal(headlineOf({ oneLine: '', whatItIs: '', title: 'T' }), 'T');

// Own categories and Work / Personal.
const anime = normalizeCategory('c1', { name: '  Anime   picks ', side: 'personal', reelIds: ['r1', 'r1', 3] });
const claude = normalizeCategory('c2', { name: 'Claude', side: 'work', reelIds: ['r1', 'r2'] });
assert.equal(anime.name, 'Anime picks');
assert.deepEqual(anime.reelIds, ['r1']);
assert.equal(normalizeCategory('c3', { side: 'nope' }).side, 'personal');
assert.equal(cleanCatName('x'.repeat(60)).length, 40);
assert.deepEqual(sortCategories([anime, claude]).map((c) => c.id), ['c2', 'c1']);
const idx = categoryIndex([anime, claude]);
assert.deepEqual(idx.get('r1')!.map((c) => c.name), ['Claude', 'Anime picks']);
const prefs = normalizeDivisionSides({ 'Claude & Coding': 'personal', Bogus: 'work', Opportunities: 'x' });
assert.deepEqual(prefs, { 'Claude & Coding': 'personal' });
// Own categories win; a reel in a Work and a Personal category shows on both sides.
assert.deepEqual(sidesOf({ bucket: 'Entertainment & Explainers' }, idx.get('r1')!, {}).sort(), ['personal', 'work']);
// No own category: its division decides (default, or his override).
assert.deepEqual(sidesOf({ bucket: 'Entertainment & Explainers' }, [], {}), ['personal']);
assert.deepEqual(sidesOf({ bucket: 'Claude & Coding' }, [], {}), ['work']);
assert.deepEqual(sidesOf({ bucket: 'Claude & Coding' }, [], prefs), ['personal']);
assert.deepEqual(sidesOf({ bucket: null }, [], {}), ['work', 'personal']);
assert.equal(inSide({ bucket: 'Opportunities', tags: [] }, 'personal', [], {}), false);
assert.equal(inSide({ bucket: 'Opportunities', tags: [] }, 'all', [], {}), true);
// Claude lane: bucket, tag or a Claude section puts a reel in it; sections don't change Work/Personal.
const save = normalizeCategory(CLAUDE_PURPOSES[0].id, { name: 'Save money', side: 'claude', reelIds: ['r9'] });
assert.equal(save.side, 'claude');
assert.equal(isClaudeReel({ bucket: 'Claude & Coding', tags: [] }, []), true);
assert.equal(isClaudeReel({ bucket: 'Opportunities', tags: ['mcp'] }, []), true);
assert.equal(isClaudeReel({ bucket: 'Deals & Shopping', tags: ['amazon'] }, [save]), true);
assert.equal(isClaudeReel({ bucket: 'Deals & Shopping', tags: ['amazon'] }, []), false);
assert.equal(inSide({ bucket: 'Deals & Shopping', tags: [] }, 'claude', [], {}), false);
assert.deepEqual(sidesOf({ bucket: 'Deals & Shopping' }, [save], {}), ['personal']);
assert.deepEqual(normalizeDivisionSides({ Opportunities: 'claude' }), {});
// Claude sections sort after Work/Personal, in their set order.
const learn = normalizeCategory('purpose-learn', { name: 'Learn & level up', side: 'claude' });
assert.deepEqual(sortCategories([learn, save, anime, claude]).map((c) => c.id), ['c2', 'c1', 'purpose-save-money', 'purpose-learn']);

// Re-evaluation request.
assert.equal(bare.reevalRequested, false);
const re = normalizeReel('q', { isBS: false, reevalRequested: true, reevalRequestedAt: { toDate: () => new Date('2026-11-29T00:00:00Z') } });
assert.equal(re.reevalRequested, true);
assert.equal(re.reevalRequestedAt, '2026-11-29T00:00:00.000Z');

// v8: Claude-first reels live only in the Claude lane; tag-only ones show in both.
assert.equal(isClaudeFirst({ bucket: 'Claude & Coding' }), true);
assert.equal(inSide({ bucket: 'Claude & Coding', tags: [] }, 'all', [], {}), false);
assert.equal(inSide({ bucket: 'Claude & Coding', tags: [] }, 'work', [], {}), false);
assert.equal(inSide({ bucket: 'Claude & Coding', tags: [] }, 'claude', [], {}), true);
assert.equal(inSide({ bucket: 'Opportunities', tags: ['claude'] }, 'all', [], {}), true);
assert.equal(inSide({ bucket: 'Opportunities', tags: ['claude'] }, 'claude', [], {}), true);
// A Work-side section (setups-hosting) still counts as a Claude section, not as Work.
const hosting = normalizeCategory('purpose-setups-hosting', { name: 'Setups & self-hosting', side: 'work', reelIds: ['L2'] });
assert.deepEqual(sidesOf({ bucket: 'Deals & Shopping' }, [hosting], {}), ['personal']);
assert.equal(isClaudeReel({ bucket: 'Deals & Shopping', tags: [] }, [hosting]), true);
// Lane: sections in set order (empty ones kept), a reel in two sections shows twice, the rest under Unsorted last.
const laneReels = ['L1', 'L2', 'L3'].map((id) => normalizeReel(id, { bucket: 'Claude & Coding' }));
const saveL = normalizeCategory('purpose-save-money', { name: 'Save money', side: 'claude', reelIds: ['L1', 'L2', 'gone'] });
const funL = normalizeCategory('purpose-fun', { name: 'Fun & personal builds', side: 'claude', reelIds: [] });
const lane = claudeLane(laneReels, [hosting, funL, saveL], 'score');
assert.deepEqual(lane.map((g) => [g.name, g.reels.length]), [
  ['Save money', 2],
  ['Fun & personal builds', 0],
  ['Setups & self-hosting', 1],
  [UNSORTED_LANE, 1],
]);
assert.equal(lane[3].reels[0].id, 'L3');
assert.equal(CLAUDE_PURPOSES.length, 9);
// Re-eval queue skips the proof doc.
const q = reevalQueue([
  normalizeReel('zz-bs-test', { reevalRequested: true }),
  normalizeReel('a1', { reevalRequested: true, reevalRequestedAt: '2026-11-28T01:00:00Z' }),
  normalizeReel('a2', { reevalRequested: true, reevalRequestedAt: '2026-11-28T02:00:00Z' }),
  normalizeReel('a3', {}),
]);
assert.deepEqual(q.map((r) => r.id), ['a2', 'a1']);

// Not BS / Paid / BS split inside a category.
const vg = verdictGroups(
  [
    normalizeReel('v1', { isBS: true, links: [{ label: 'x', paid: true }] }),
    normalizeReel('v2', { links: [{ label: 'y', url: 'https://a.b', paid: true }] }),
    normalizeReel('v3', {}),
  ],
  'score',
);
assert.deepEqual(vg.map((g) => [g.name, g.reels.map((r) => r.id)]), [['Not BS', ['v3']], ['Paid', ['v2']], ['BS', ['v1']]]);
assert.deepEqual(verdictGroups([normalizeReel('v4', {})], 'score').map((g) => g.name), ['Not BS']);

// Implement task text.
const task = implementTask(normalizeReel('reel-7', { title: 'Free MCP setup', igUrl: 'https://www.instagram.com/reel/X/', links: [{ label: 'VPS', paid: true, note: '$5/mo' }] }));
assert.ok(task.includes('Ascend reel id: reel-7'));
assert.ok(task.includes('VPS (PAID): $5/mo'));
assert.ok(task.includes('without asking him first'));
assert.ok(!/[–—]/.test(task));

// Verdict preview: first sentences only.
assert.equal(firstSentences('One. Two! Three? Four. Five.', 3), 'One. Two! Three?');
assert.equal(firstSentences('Only one sentence here', 3), 'Only one sentence here');
assert.equal(firstSentences('Costs $8.79/mo. Renews at $14.99. Paid ad. Skip.', 2), 'Costs $8.79/mo. Renews at $14.99.');
assert.equal(firstSentences('', 3), '');

// Swipe Review's one-word call.
const qc = (o: Record<string, unknown>) => quickCall(normalizeReel('q', o));
assert.equal(qc({ score: 9, isBS: true }), 'crap');
assert.equal(qc({ score: 9, forYou: 'NO, not for you.' }), 'crap');
assert.equal(qc({ score: 9, forYou: 'SKIP: already have it.' }), 'crap');
assert.equal(qc({ score: 8, forYou: 'YES: do it.' }), 'asap');
assert.equal(qc({ score: 6 }), 'worth');
assert.equal(qc({ score: 3 }), 'crap');
assert.equal(qc({ forYou: 'Yes, worth a try.' }), 'worth');
assert.equal(qc({}), 'unrated');

// Swipe v10: deadlines read from text only right after a deadline word.
assert.equal(deadlineFromText('Fully funded, apply by 28 Feb 2027.', '2026-11-20T00:00:00Z'), '2027-02-28');
assert.equal(deadlineFromText('Applications close on June 19th, so hurry', '2026-11-20T00:00:00Z'), '2027-06-19');
assert.equal(deadlineFromText('⏰ Deadline: 28 February 2025, 17:00 Hrs', null), '2025-02-28');
assert.equal(deadlineFromText('Last date: 4th dec #ad', '2026-11-25T10:00:00Z'), '2026-12-04');
assert.equal(deadlineFromText('valid till 2026-12-31 only', null), '2026-12-31');
assert.equal(deadlineFromText('Paid internship, applications close 3 Jan 2027.', null), '2027-01-03');
assert.equal(deadlineFromText('Doors close Dec 20', '2026-11-30T00:00:00Z'), '2026-12-20');
assert.equal(deadlineFromText('Reel by @x (shared 2025-03-01). Launched 3 Mar 2025.', null), null);
assert.equal(deadlineFromText('He still 12 Jan works', null), null);
const now = new Date('2026-12-04T12:00:00Z');
const dl = (o: Record<string, unknown>) => reelDeadline(normalizeReel('d', o), now);
assert.equal(dl({ deadline: '2026-12-04' })?.label, 'Ends today');
assert.equal(dl({ deadline: '2026-12-05' })?.label, 'Ends tomorrow');
assert.equal(dl({ deadline: '2026-12-07' })?.daysLeft, 3);
assert.equal(dl({ deadline: '2026-12-01' })?.ended, true);
assert.equal(dl({ deadline: '2026-12-07', oneLine: 'apply by 1 Jan 2030' })?.from, 'muse');
assert.equal(dl({ oneLine: 'Registration closes 13 Jan 2027' })?.day, '2027-01-13');
assert.equal(dl({ oneLine: 'no dates here' }), null);
assert.equal(normalizeReel('n', { deadline: 'soon' }).deadline, null);
assert.equal(normalizeReel('n', { doNow: 'NOW' }).doNow, 'now');
assert.equal(normalizeReel('n', { doNow: 'maybe' }).doNow, null);

// Card answers: Muse's fields win, else FOR YOU / verdict / next action and the call.
const ca = (o: Record<string, unknown>) => { const r = normalizeReel('c', o); return cardAnswers(r, reelDeadline(r, now)); };
assert.deepEqual(ca({ score: 9, whyGood: 'Free and fast.', howToUse: 'Use it for Glood.', doNow: 'later', doNowWhy: 'After exams.' }), {
  whyLabel: "What's good", why: 'Free and fast.', use: 'Use it for Glood.', now: { call: 'later', label: 'Later', reason: 'After exams.' },
});
const fy = ca({ score: 9, forYou: 'YES — saves you a paid tool. Second line.', nextAction: 'Install it. Then test.' });
assert.equal(fy.why, 'Saves you a paid tool.');
assert.equal(fy.use, 'Install it.');
assert.equal(fy.now.label, 'Yes, now');
assert.equal(ca({ score: 2, verdict: 'A funnel. Skip.' }).whyLabel, 'Why not');
assert.equal(ca({ score: 2 }).now.call, 'no');
assert.equal(ca({ score: 6, deadline: '2026-12-06' }).now.call, 'now');
assert.equal(ca({ score: 9, deadline: '2026-11-01' }).now.label, 'Too late');
assert.equal(ca({ score: 6 }).now.label, 'Later');

// Decks: deadline reels sit apart; kept ones leave every deck but Kept.
const pool = [
  normalizeReel('a', { score: 9, bucket: 'Opportunities' }),
  normalizeReel('b', { score: 6, bucket: 'Opportunities', deadline: '2026-12-10' }),
  normalizeReel('c', { score: 6, bucket: 'Deals & Shopping', deadline: '2026-12-06' }),
  normalizeReel('e', { score: 2, deadline: '2025-01-01' }),
  normalizeReel('f', { score: 6 }),
  normalizeReel('k', { score: 9 }),
];
const dk = swipeDecks(pool, new Set(['k']), now);
const ids = (id: string) => dk.types.find((t) => t.id === id)!.reels.map((r) => r.id);
assert.deepEqual(ids('ending'), ['c', 'b']);
assert.deepEqual(ids('ended'), ['e']);
assert.deepEqual(ids('asap'), ['a']);
assert.deepEqual(ids('worth'), ['f']);
assert.deepEqual(ids('all'), ['c', 'b', 'a', 'f', 'e']);
assert.deepEqual(dk.kept.reels.map((r) => r.id), ['k']);
assert.deepEqual(dk.groups.map((g) => [g.label, g.reels.length]), [['Opportunities', 2], ['Deals & Shopping', 1], ['Other', 2]]);

console.log('reels logic: all passed');
