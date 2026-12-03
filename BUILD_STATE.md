# Build state: Reels Library v9 (Swipe Review) and leftover proofs

## Goal (finish line)
- Swipe Review (v9) verified: card order, points before embed, swipe left/right, vertical scroll does not change cards, arrow keys, A archive, Esc exit, end card, per-list queue order.
- Live-site proofs with JasMehr's account: v9 proofs 1 to 7, v8 proofs 1 to 5, v7 proofs 1 and 4.
- Test docs cleaned up: no `zz-*` docs left in users/{uid}/reels.

## Stages
1. Build Swipe Review and ship it. **done** c99e7db (build, tests, rules untouched)
2. Dev-only preview page (sample data, no sign-in) to verify Swipe Review interactions locally. **done** (all local checks pass: order, points before video, 3-sentence verdict, 3 claims, one iframe, arrows, A, Esc, Remove confirm, Full review, bucket order, tag end card, phone swipes, vertical scroll ignored)
3. Live-site proofs with his account (v9 1 to 6, v8 1 to 5, v7 1 and 4). **todo, blocked** (needs a signed-in browser)
4. Cleanup: delete `zz-bs-test` and any `zz-*` plants. **done** (zz-bs-test deleted, 12 other test ids confirmed absent)

## Now
Only stage 3 is left, and it waits on a signed-in browser (Chrome extension still not connected on 4 Dec). When it is available: re-plant 3 test reels (tag zz-swipe, future sharedAt) and a reevalRequested plant, run v9 1 to 6, v8 1 to 5, v7 1 and 4 on the live site, then delete every zz-* doc.

## Blocked (needs JasMehr)
- A browser signed in to https://ascend-delta-sage.vercel.app that Claude can drive. Either:
  - Claude in Chrome: open Chrome, click the Claude extension icon, sign in (install: https://chromewebstore.google.com/detail/fcoeoabgfenejglbffodgkkbkcdhcgfn), or
  - the Claude app's built-in browser pane: sign in to Ascend there once.
  Waits on it: stage 3.

## How to run and test
- `npm run lint` (tsc), `npm test`, `npx vite build`.
- Dev server: preview_start `ascend-dev` (port 3000). Preview page: http://localhost:3000/reels-preview.html (dev only, never built for production).
- Firestore admin reads/writes for test docs: Firebase CLI login token via REST (scripts live in the session scratchpad, not the repo).
- Live site: https://ascend-delta-sage.vercel.app (Vercel deploys main).
