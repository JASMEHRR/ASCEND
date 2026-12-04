# Build state: Reels swipe v10 (keep / discard, answers under the reel, deadline decks)

**Status: finished (4 Dec 2026), checked live on his account. v11 (024f482) added swipe up = Implement, labels behind the card, Undo in the swipe top bar.**

## Goal (finish line)
JasMehr, 4 Dec 2026: swipe left = keep, swipe right = discard. Under each reel: is it good, what is good about it, how to use it, should I do it now. Deadline reels (only active till a date) kept apart. Opening swipe first shows every type of reel to pick from.
Done means, checked at phone width on the preview page and live on his account:
- Swipe picker lists decks with counts: Ending soon, Already ended, Do ASAP, Worth it, Not rated, Crap, All, each division, Kept.
- In a deck: left = keep (recorded, leaves the decks), right = discard (archived, Undo). Stamps while dragging. Buttons match: Keep on the left, Discard on the right.
- Card: call tag, deadline chip, headline, What's good / Why not, How to use, Do it now.
- List rows swipe the same way (left keep, right discard).
- Muse briefed on the new optional fields (deadline, whyGood, howToUse, doNow, doNowWhy) and asked to backfill.
- Rules untouched (kept list lives in reelPrefs/swipe, already owner-writable).

## Stages
1. Logic: deadline parser, card answers, decks, kept store; tests. **done** bd49f12
2. Swipe screen: picker + deck, left keep / right discard, card answers. **done** bd49f12
3. List rows: same swipe meaning; Ending soon chip on Reels home. **done** bd49f12
4. Preview page samples; verify at 390 with synthetic touch; ship. **done** bd49f12 (375x812 and 375x667)
5. Muse brief (doc section 11 + inbox task). **done** coach-inbox/DmQQVUmvGAXUxZzCaOZ4
6. Live check on his account; report. **done, partly unverified**: new ReelsHub chunk confirmed live (Ending soon, Already ended, left to keep, reelPrefs present); owner rule allows reelPrefs writes. A signed-in keep/discard on his account was not run: Claude in Chrome disconnected. Every interaction was verified on the dev preview page at 375x812 and 375x667.

## Now
Nothing in progress. v11 checked live on his account in Chrome (4 Dec 2026): keep + Undo and discard + Undo both restore his data (verified via REST). Implement was checked on the preview page only, so no test task reached Muse.

## Blocked (needs JasMehr)
Nothing.

## How to run and test
- `npx tsc --noEmit -p .`, `npm test`, `npx vite build`.
- Dev server: preview_start `ascend-dev` (port 3000). Preview page: http://localhost:3000/reels-preview.html (dev only, sample data, no sign-in).
- Live checks: Chrome (signed in) on https://ascend-delta-sage.vercel.app with a same-origin 390px iframe.
- Firestore admin reads/writes: Firebase CLI login token via REST (scripts in the session scratchpad).
