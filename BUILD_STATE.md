# Build state: calmer Ascend (phone first), walkthrough, plain Connections

**Status: finished (4 Dec 2026).**

## Goal (finish line)
JasMehr said (4 Dec 2026): swipe still not working; phone too filled, not minimal, hard to understand, no walkthrough, connections not understandable.
Done means, checked live at phone width (390) and desktop:
- Swipe Review swipes on the video itself.
- Phone: small header with the page name, a 5-slot labelled bottom bar (4 pages + More), everything else in More. No floating clutter over content.
- A first-run walkthrough, plus a "?" on every page that explains it in plain words.
- Home shows one clear thing first, no duplicates.
- Connections: each service says what it does, whether it is connected, and has one button. No developer messages.
- No page goes blank after a deploy.
- His 28 Nov choice holds: Stocks, Physio, Vision, Purchases, Journal off, and a stale device can no longer switch them back on.

## Stages
1. Swipe on the video (see-through swipe layer, whole-screen gestures, flick). **done** 9a2352e
2. Sync fix (no writes before the account's fresh copy arrives) + turn the five pages off again + no blank screen after a deploy. **done** 3f0898a (modules switched off again by REST after deploy)
3. Phone shell: page-name header, labelled bar (4 + More), More sheet holds the rest and Settings. **done** fe7bc91
4. Walkthrough: first-run tour + per-page "?" guide. **done** fe7bc91 (+ guide waits for the tour)
5. Home declutter. **done** df9cc88
6. Settings fits the phone; Connections rewritten as plain cards. **done** df9cc88
7. Page pass at 390: Internships, Reels, Arena, Strategy, Timetable, Attendance, My Modules. **done** a35ff0a
8. Verify live (390 + desktop), ship, report. **done** 62ed4f0, 6d9b21e, 8cbdea2 (tour card beside tall targets), 891ce2a (sync: direct server read so saving starts on a warm-cache device; save verified on his account)

## Now
Nothing in progress. Finished 4 Dec 2026.

## Blocked (needs JasMehr)
Nothing.

## How to run and test
- `npx tsc --noEmit -p .`, `npm test`, `npx vite build`.
- Dev server: preview_start `ascend-dev` (port 3000); localhost is not signed in. Live checks: Chrome (signed in) on https://ascend-delta-sage.vercel.app with a same-origin 390px iframe.
- Firestore admin reads/writes: Firebase CLI login token via REST (scripts in the session scratchpad).
