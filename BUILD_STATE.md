# Build state: Reels Library v9 (Swipe Review) and leftover proofs

## Goal (finish line)
- Swipe Review (v9) verified: card order, points before embed, swipe left/right, vertical scroll does not change cards, arrow keys, A archive, Esc exit, end card, per-list queue order.
- Live-site proofs with JasMehr's account: v9 proofs 1 to 7, v8 proofs 1 to 5, v7 proofs 1 and 4.
- Test docs cleaned up: no `zz-*` docs left in users/{uid}/reels.

**Status: finished (4 Dec 2026).**

## Stages
1. Build Swipe Review and ship it. **done** c99e7db (build, tests, rules untouched)
2. Dev-only preview page (sample data, no sign-in) to verify Swipe Review locally. **done** 8ac99c5
3. Live-site proofs with his account. **done** (one bug found and fixed: d9b3c6a, reels opened from the Re-evaluation list when the switch excluded them)
   - v9 1 to 6 pass on the live site; 7 (build, rules untouched) passed at stage 1.
   - v8 1 to 5 pass.
   - v7 1 passes in the phone layout (Chrome window would not resize to desktop width); v7 4 passes.
4. Cleanup. **done** (zz-bs-test, zz-swipe-1..3, zz-reeval-plant deleted; other test ids confirmed absent)

## Now
Nothing in progress.

## Blocked (needs JasMehr)
Nothing.

## How to run and test
- `npm run lint` (tsc), `npm test`, `npx vite build`.
- Dev server: preview_start `ascend-dev` (port 3000). Preview page: http://localhost:3000/reels-preview.html (dev only, never built for production).
- Firestore admin reads/writes for test docs: Firebase CLI login token via REST (scripts live in the session scratchpad, not the repo).
- Live site: https://ascend-delta-sage.vercel.app (Vercel deploys main).
