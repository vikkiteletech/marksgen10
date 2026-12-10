# v8.3: Weakness rules, new leaderboard, chapter filter, live-video links

**Run order on an existing project:** `10_v8_3_weakness_and_leaderboard.sql` in the Supabase SQL Editor, **once** (running it twice is harmless). If you have not run 08 and 09 yet, run them first, in that order. Do not run `01_fresh_install.sql`. No new Vercel variables. Redeploy and hard refresh.

If you deploy before running file 10, nothing breaks: Weakness uses the old "right once = cleared" rule, the leaderboard shows the old ranking, and "My points" says it needs migration 10.

## 1. Videos: live and finished-live links now work
The bulk upload and the single-video form only understood `watch?v=`, `youtu.be/`, `/embed/` and `/shorts/`. A live stream, or a stream that has ended and became a recording, is shared as `youtube.com/live/ID`, which was rejected as "link not valid". Fixed in the new `ytparse.js`, used by the single form, the bulk box and the Quick editor. It now also accepts `m.youtube.com`, `music.youtube.com`, `/v/`, `youtube-nocookie.com`, links with `?si=` or `&t=`, a bare 11-character video id, and a video link that also carries `&list=` (counted as the single video). Playlist links work as before. Tested with 17 link shapes.

## 2. Weakness & Improvement rules
Every open mistake now has a repeat plan. The rules are shown on the page, read from the database settings:
- **Repeat the question.** The first repeat opens 1 day after the mistake. Each correct repeat opens the next one later (default 3 days). A mistake needs **2 correct repeats on different days**. Admin → Settings: `weak_gaps` (default `1,3`; `1,3,7` would need three repeats).
- **Two similar questions.** Each practice session gives the original question plus **exactly two new similar questions per topic** (AI). To clear a mistake on its last repeat, at least **1 of the 2** similar questions must be right (`weak_similar_needed`, 0 to 2). If the AI cannot make similar questions, the original alone decides.
- **Wrong answer:** that mistake goes back to the start and is due tomorrow. **Practising early** is allowed but does not count, so cramming in one sitting cannot clear a mistake.
- **A card clears** when every question on it is cleared; then it leaves the page. Cards show repeat dots, a progress bar, "Due now" or the next repeat date, and the button reads "Practise now (N due)" or "Practise early".
- **Study plan:** a mistake's fix task is not placed before its repeat date (and the Sunday deep revision is not before it either).
- The server decides (`weakness_retry`), not the browser.

## 3. Leaderboard redesign and point history
- Rankings for **All time / This week / Today**, a podium, your position pinned even if you are outside the top 50, "**19.5 pts to pass @name**", a 7-day mini chart, and the rules with the current values.
- **My points** tab: your balance, total earned and lost, a total per source, and every point event with the reason: check-in, finished the whole day plan, AI tool used (names the tool and chapter), missed task (names the task, charged once). "Show older" loads more.
- Fixed two old layout bugs: the podium points pill collided with the landing page's `.pp` style and rendered as a giant tilted card, and the "Your position" card had white text on a pale background.
- Point rules are unchanged. Points never drop below 0, which the page says.

## 4. Chapter filter in the quiz and mock results list
A Chapter dropdown beside the subject and result filters. It lists only chapters that have a counted quiz or mock (with counts), plus "Whole subject, no chapter". Changing the subject resets it. All three filters combine.

## Tests
`npm test` runs 62 JavaScript tests (new: link parser, repeat dates in the planner). `npm run test:sql` runs the database tests (01 to 10; 08, 09 and 10 twice) including 29 new assertions for the repeat rules, point history and leaderboard views. `node tests/browser/run.js` drives the new screens in real Chromium with a stubbed database (needs Playwright).

## Honest limits
- The screens were checked in headless Chromium with a stubbed database, not against your live Supabase and AI keys. Please open Weakness, Leaderboard (all three tabs) and the Videos bulk box once after deploying.
- The "similar questions" still come from the existing AI endpoint; if it is slow or offline the session runs with the originals only.
- Students can technically still edit their own mistake rows through the API (existing row policy); the page itself always goes through the server rule.
- Not built: AI sheets and AI quiz from past-year questions, admin bulk question import, the quiz/mock badge picker, the CBSE blog manager, and the screen for editing chapter progress later.
