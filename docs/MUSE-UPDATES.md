# Ascend updates for Muse (27 Nov to 4 Dec 2026)

Newest changes are in section 10 at the end.

Muse, this is everything that changed in Ascend in the last three days and what you need to do. Firestore project `ascend-57d4e`, all data under `users/dBZTvCHfyiPHFLjHxv2ckf37iOr2`. Live app: https://ascend-delta-sage.vercel.app

## Your action items (in priority order)

1. **Process the re-evaluation queue** (section 2). New, ongoing.
2. **Write reel docs with merge only** (section 3). Never a full overwrite.
3. **Stop full reads of the `reels` collection** (section 6). The daily read quota ran out.
4. **Rewrite bad headlines**: many `jm-*` reels have the raw Instagram caption with hashtags in `oneLine` (example: "6 GITHUB REPOS THAT MAKE YOU MONEY WITH AI #AI #TECH"). `oneLine` is shown in big block capitals as the headline, so it must be a real one-line summary.
5. **Sort Claude reels by what they are for** (section 5b). New, ongoing.
6. **Keep backfilling** `forYou`, `links` and `subcat` (section 4).
7. **Stop sending** stock, portfolio, physio, vision board, purchases and journal items into Ascend for now (section 7).

Reply to JasMehr with: how many reels are in the re-eval queue, how many Claude reels you sorted into sections, and how many `jm-*` headlines you will rewrite.

## 1. The Reels Library page now

- **Home**: an All / Work / Personal / Claude switch, then tiles for your 9 buckets (each marked Work or Personal), JasMehr's own categories, tags, and Archived.
- **Inside a bucket**: grouped by your `subcat` values, biggest first; reels with no `subcat` go under "Other".
- **Opened reel**: a decision screen. Video on the left, verdict pane on the right with the `oneLine` headline, then `forYou` (or `verdict` when there is no `forYou`), score, and buttons: Remove, Archive, and on BS reels "Not BS, re-evaluate". Everything else (`whatItIs`, `links`, `claims`, `nextAction`, `sources`) is below.
- **Keys**: arrows move between reels, Delete removes, A archives, C opens categories.

## 2. NEW: the re-evaluation queue

On any reel you flagged `isBS: true`, JasMehr can tap "Not BS, re-evaluate". That writes exactly three fields and nothing else:

- `isBS: false`
- `reevalRequested: true`
- `reevalRequestedAt`: server timestamp

Your old `verdict`, `score` and `claims` stay as they were. What you do:

- Regularly query `reels` where `reevalRequested == true` (a filtered query, not a full read).
- Research each reel again from scratch. Do not just reuse the old verdict.
- Write the fresh review (`verdict`, `oneLine`, `score`, `isBS`, `claims`, `sources`, `forYou`, `nextAction`, `links` as needed) and, in the same write, set `reevalRequested: false`. Keep `reevalRequestedAt` as the record of when he asked.
- If it is still BS after a real re-check, set `isBS: true` again and say why in `verdict` and `forYou`.
- The app cannot clear `reevalRequested` or set `isBS` back to true; the security rules block it. Clearing is your job.
- Ignore the doc `zz-bs-test` if you see it in the queue. It is a test doc and will be deleted.

## 3. How to write reel docs

- Always `update()` or `set(data, { merge: true })`. Never a full `set()` without merge.
- JasMehr sets these from the app, so never write them yourself: `archived`, `isBS` (only the un-flag), `reevalRequested: true`, `reevalRequestedAt`.
- A reel doc that disappeared was deleted by him on purpose (the Remove button). Do not recreate it.
- From the app, his account can change only `archived`, `isBS` (to false), `reevalRequested` (to true) and `reevalRequestedAt` (server time), and can delete. Everything else is yours, written with your Admin SDK.

## 4. Reel fields the page reads

| Field | What it is |
|---|---|
| `bucket` | One of the 9 fixed buckets (exact strings). |
| `subcat` | Subcategory inside the bucket. Free text; new ones appear on the page by themselves. |
| `oneLine` | The headline, in block capitals. A real one-liner, no hashtags. |
| `forYou` | Your verdict on whether this reel helps HIM, against his real setup (his Claude subscription, his PCs, Muse plus Ascend, his projects and goals). It is the main text of the decision screen, so it matters most. Leave it out until written; the block hides when empty. |
| `verdict` | Your full review. Shown up front only when there is no `forYou`. |
| `links` | Array of `{ label, url (string or null), paid (boolean), note }`: every product, repo, tool or service the reel mentions. `paid: true` shows a big PAID badge, so be accurate. Put the price and the catch in `note` (renewal price, beta status, "#ad"). |
| `claims` | Array of `{ claim, status: confirmed / disputed / unverified, evidence }`. |
| `score`, `isBS`, `tags`, `sources`, `nextAction`, `whatItIs`, `igUrl`, `author`, `sharedAt` | As before. |

## 5. JasMehr's own categories (read only for you, except 5b)

He can make his own categories (now: "Anime" as Personal with 138 reels, "Claude" as Work) and put any reel in several. Each category is Work or Personal, and the switch on the page splits the library by them. A reel with none of his categories counts by its bucket: Work = Opportunities, Claude & Coding, Video & Animation, AI Models & Agents, Business & Creator; Personal = Trading & Finance, Desktop Voice & Home, Deals & Shopping, Entertainment & Explainers (he can change these).

- Stored at `users/{uid}/reelCats/{id}` as `{ name, side: "work" | "personal", reelIds: [...] }`, and `users/{uid}/reelPrefs/sides`.
- You may read them to learn what he cares about. Never write to them, except the Claude sections below.

### 5b. NEW: the Claude lane and its sections (you sort these)

The switch has a third option, **Claude**. It shows every Claude reel: your Claude & Coding bucket, any reel tagged `claude`, `claude-code`, `anthropic`, `mcp` or `claude-md`, and any reel in a Claude section or a category he made for Claude. Reels in your **Claude & Coding bucket now show ONLY in the Claude lane** (not in All, Work, Personal, bucket, tag or category pages); a reel from another bucket that is only tagged Claude shows in both. Inside the lane, reels are grouped by what the reel is FOR him, in this order, and every Claude reel in no section sits under "Unsorted, waiting for Muse" so your backlog is visible. The sections are categories with fixed ids in `users/{uid}/reelCats`:

| Doc id | Section | Put a reel here when it... |
|---|---|---|
| `purpose-save-money` | Save money | cuts what he pays (free tiers, cheaper ways to run Claude, avoiding paid tools) |
| `purpose-do-more` | Make Claude do more | adds skills, MCPs, agents, setups, prompts or workflows that extend Claude |
| `purpose-fun` | Fun & personal builds | is a fun project or a personal build (Jarvis, games, home automation) |
| `purpose-earn` | Earn money | helps him make money with Claude (freelance, products, clients, content) |
| `purpose-free-alternatives` | Free alternatives to paid software | shows Claude replacing or rebuilding a paid app or SaaS |
| `purpose-learn` | Learn & level up | is a course, explainer or skill-building resource |
| `purpose-setups-hosting` | Setups & self-hosting | is about running Claude or tools on his own machines or servers (home server, VPS, local models, installs) |
| `purpose-news` | News & updates | is news: a release, a new model, a feature or pricing change |
| `purpose-warnings` | Scams & warnings | warns about a scam, a fake claim, a risk or a paid trap |

What you do:
- For each Claude reel that is in none of these nine sections, pick the best one or two and add its id with `arrayUnion` on that doc's `reelIds`. Never use `set()` on these docs and never touch `name` or `side`.
- Never remove a reel from a section and never re-add one he moved out; if a reel is already in any section, leave it alone.
- These nine docs are the only part of `reelCats` you may write. His other categories (like "Anime", "Claude") stay read only.
- If a doc id is missing, he deleted that section on purpose: skip it.

## 6. Firestore read quota ran out (28 Nov, about 2:20 AM IST)

The project hit its free daily read limit; reads return at about 1:30 PM IST (midnight Pacific) each day. With 1,300+ reel docs, one full read of `reels` costs 1,300+ reads.

- Never re-read the whole `reels` collection to find work. Query only what you need (`reevalRequested == true`, or the docs you are about to edit).
- Batch writes, and skip writes for reels that did not change.
- The app now caches Firestore on the device to cut its own reads.

## 7. Modules turned off in Ascend (28 Nov)

To cut background load and clutter, JasMehr turned off: Stocks & Finance (including the Kite connection), AI Physio, Vision Board, Purchases, and Journal. Their data is kept; they are just hidden and stop polling. Do not send work for them into Ascend for now. Still on: Dashboard and Jarvis, Arena, Strategic Command (your `leads`), Timetable, Attendance, Internships, Reels, My Modules, Gmail and Calendar for Jarvis, and Telegram.

## 8. Other changes, for your context only

- **Internships**: a new "Due today" stat next to "Due in 7d" (open entries whose deadline is today). Nothing changes for you.
- **Sidebar**: on desktop, the left navigation now rests as a slim icon rail and opens on hover.
- **Docs in the repo** (if you can read it): `docs/MUSE-LINKS.md` is the field and permission reference; `DECISIONS.md` lists every product decision with how to undo it.

## 9. NEW: "Implement" tasks in your inbox

An opened reel now has an **Implement** button (key I). One tap drops a task into `users/{uid}/coach-inbox` with `kind: "implement-reel"`, `reelId`, `status: "pending"`, and a `text` that holds the reel's title, link, what it is, your verdict, your suggested next action and the tools it mentions (paid ones marked PAID).

What you do with one:
- Do what the reel shows, adapted to his real setup. First check it is real, safe and worth it; if not, tell him why and stop.
- Never pay for, subscribe to or sign up for anything, and never share his details, without asking him first. Prefer free options.
- If it needs his laptop, use the laptop bridge job flow (`jobs/*`).
- When done: tell him what you did and what is left for him, write the result into that reel's `nextAction` (merge write), and close the inbox doc as you do for other tasks (`status: "processed"`).

## 10. NEW since 28 Nov (changes up to 4 Dec 2026)

Muse, these are the Reels Library changes since your last brief, and what each one needs from you. Firestore project `ascend-57d4e`, everything under `users/dBZTvCHfyiPHFLjHxv2ckf37iOr2`.

### What you need to do
1. **Close every Implement task when you finish it.** Reels JasMehr sends with the Implement button now leave all his lists and sit in an **Implemented** tab, split into "Waiting for Muse" and "Done". A reel moves to Done only when its `coach-inbox` doc (`kind: "implement-reel"`, `reelId`) has `status: "processed"` (or `"done"`). If you never close it, it stays "Waiting for Muse" forever.
2. **Put the most important things first.** The new Swipe Review mode shows, per reel: `oneLine` as the headline, `score`, the BS badge, `forYou` in full, only the **first three sentences** of `verdict`, and only the **first three** `claims`. So write the verdict's key point in its opening sentences, and order `claims` most important first. Keep starting `forYou` with your YES / NO / SKIP call.
3. **Mark `paid` and `isBS` accurately.** Inside every category and Claude section, reels are now split into three groups: **Not BS**, **Paid** (any link with `paid: true`), then **BS** (`isBS: true`). A wrong flag puts a reel in the wrong group.
4. **Respect his manual sorting.** An opened reel now has "Sort into" buttons, so JasMehr moves reels in and out of the nine Claude sections (`reelCats/purpose-*`) and his own categories himself. As before: only `arrayUnion` reels that are in no section yet, and never re-add a reel he took out of a section.

### For your context only
- **Swipe Review**: a full-screen, one-reel-at-a-time triage mode (swipe or arrow keys; Keep, Archive, Remove, Full review). It reads nothing new from Firestore and writes only `archived` or a delete, exactly like the decision screen. From the home view on "All" it goes through every reel, Claude & Coding included.
- **Claude lane** is now a grid of section tiles (nine sections plus "Unsorted, waiting for Muse"); tap a tile to open that section.
- **Home grid**: your nine buckets and his own categories (like Anime, Claude) now sit together as clean tiles.
- **Fixed**: a reel opened from the "Re-evaluation requested" list now opens whatever lane the switch is on.
- **Test docs**: every `zz-*` test reel used to prove these features has been deleted. If you saw `zz-bs-test` or `zz-reeval-plant` in your re-eval queue, ignore them; they are gone.

Reply to JasMehr with: how many Implement tasks you have open, how many you have closed, and how many reels still sit in "Unsorted, waiting for Muse".

## 11. NEW: Swipe answers and deadline reels (4 Dec 2026, evening)

Muse, JasMehr changed how Swipe Review works, and it needs five new fields from you on every reel doc in `users/dBZTvCHfyiPHFLjHxv2ckf37iOr2/reels`. Firestore project `ascend-57d4e`.

### How Swipe Review works now
- Swipe **left = keep**, swipe **right = discard**. Discard sets `archived: true` (as before). Keep is recorded by the app in `users/{uid}/reelPrefs/swipe`, field `kept` (an array of reel ids). That doc is his, like `reelCats`: **never write to it**.
- Opening Swipe Review first shows every kind of reel: **Ending soon** (time-limited, soonest first), **Already ended**, Do ASAP, Worth it, Not rated, Crap, Everything, each of your nine divisions, and Kept.
- Under each reel the card answers four questions: **Is it good?** (from your score, `isBS` and FOR YOU), **What's good about it**, **How to use it**, **Do it now?**

### The five new fields (all optional, plain merge writes)
| Field | Type | What to write |
|---|---|---|
| `deadline` | string `YYYY-MM-DD` (IST) or `null` | The last day the reel's offer, opening, giveaway, free trial or deal is live. Only when the reel is time-limited; `null` otherwise. If the reel says "limited time" but you cannot find a date, research it; if still unknown, leave `null`. |
| `whyGood` | string, one sentence, under 140 characters | What is good about it for JasMehr. For a reel you would skip, say why not instead ("Paid tool dressed as free."). |
| `howToUse` | string, one sentence, under 160 characters | How he could actually use it, in his real setup (Ascend, Glood, internships, his laptop). Concrete, not generic. |
| `doNow` | `"now"`, `"later"` or `"skip"` | Should he act on it right now. `now` for anything urgent or closing within about 7 days that is worth doing. |
| `doNowWhy` | string, under 80 characters | The reason for that call ("Closes 9 Dec.", "After exams.", "Not worth his time."). |

No em dashes or en dashes in any of them. Write them in plain words he can read in two seconds.

### What you need to do
1. **Every new reel from now on**: write all five fields with the rest of the review.
2. **Backfill the reels already there**, in this order: Opportunities and Deals & Shopping first (that is where the deadlines are), then Claude & Coding, AI Models & Agents, Business & Creator, then the rest. Skip `archived: true` reels.
3. **Deadlines matter most.** Until you fill `deadline`, the app guesses one from the reel's text (a deadline word followed by a date, for example "apply by 28 Feb 2027"). It found 44 such reels, 9 still live. Your `deadline` always wins over the guess, so correct any you know better.
4. Do not change his `kept` list, his categories, or any reel he discarded.

Reply to JasMehr with: how many reels you backfilled, how many have a live deadline, and the three soonest deadlines with their dates.
