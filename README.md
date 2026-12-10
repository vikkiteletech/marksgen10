# OnlyBoards v8.3: weakness rules, leaderboard history, chapter filter (on top of v8.2)

**New in v8.3: read `UPDATE-v8.3.md`.** Run `supabase/10_v8_3_weakness_and_leaderboard.sql` once after 08 and 09.

## v8.2: server-verified planner and analytics (on top of v8)

**Existing deployment? Read `UPDATE-v8.1.md` first.** Short version: replace the repo with this ZIP, run `supabase/08_v8_1_operational_day_and_security.sql` and then `supabase/09_v8_2_analytics.sql`, each **once** (after the `07_planner_8am_next_day.sql` you already ran), redeploy, hard refresh. **Never re-run `01_fresh_install.sql` on an existing database.**

## Migration order
| New empty project | Existing project (already on v8 / file 07) |
|---|---|
| 01, 03, 04, 05, 06, 07, **08, 09, 10** (then 02 to make yourself admin) | run **08**, **09**, then **10** (all safe to run twice; skip any you already ran) |

## Planner day (single definition)
`planner_day(t) = date( t in Asia/Kolkata minus 8 hours )`. 08:00:00 IST starts a new planner day; midnight does nothing. 04:00 to 07:59:59 IST is the prep window in which the next day's plan can be created while the current day stays open. Implemented identically in `opday.js` (browser) and `public.planner_op_day()` (database). The database is the authority: it rejects writes to closed or not-yet-open days.

## Tests
```
npm test          # 62 JavaScript tests: day logic, scheduler scenarios, chapter badges, analytics screens, static checks, stub-browser smoke test of planner.js
npm run test:sql  # needs local PostgreSQL: builds a scratch DB from 01-10 (08, 09 and 10 twice) and runs the server-side assertions
```

# OnlyBoards — clean setup (v6.7)

This ZIP is a clean deployment package for a **new Supabase project**. It keeps the existing OnlyBoards GitHub/Vercel workflow and includes the bundled 2023–2026 PYQ analysis data.

## What is included

- Landing page: `index.html`, `home.css`, `home.js`
- Study app: `app.html`, `style.css`, `v4.css`, `v6.css`, `app.js`, `engine.js`, `study.js`, `tools.js`, `admin.js`, `learn.js`, `planner.js`, `insight.js`, `admin2.js`
- AI endpoint: `api/ai.js`
- Chapter-wise Quick Quiz and Mock card layout fixes
- Direct AI Quiz/Mock generation, locked to the CBSE Class X 2026–27 board syllabus
- English section weightage and literature chapter list
- Bundled PYQ archive: `data/pyq-analysis-2023-2026-preliminary.json`
- Fresh database setup: `supabase/01_fresh_install.sql`
- WhatsApp planner gate migration: `supabase/03_whatsapp_channel_gate.sql`
- v6.2 AI cache + planner-day migration: `supabase/04_ai_cache_and_planner_day.sql`
- First-admin setup: `supabase/02_make_first_admin.sql`
- Vercel settings: `vercel.json`, `package.json`

For a new empty Supabase project, run the fresh install, WhatsApp gate migration and v6.2 migration in that order. For an existing OnlyBoards deployment, do **not** rerun the fresh-install SQL; apply any earlier migrations that your database still needs. These v6.7 UI and AI logic changes do not add a new SQL migration.

## 1. Configure Supabase in the code

Open `config.js` and replace the placeholders with the values from your **new Mumbai Supabase project**:

```js
window.CFG = {
  SUPABASE_URL: "https://YOUR_NEW_PROJECT_REF.supabase.co",
  SUPABASE_ANON_KEY: "YOUR_NEW_PUBLISHABLE_OR_ANON_KEY"
};
```

Find these in Supabase → Project Settings → API. Use the Project URL and the **publishable key** (or legacy `anon` public key). Never put a `service_role` or secret key in `config.js` or browser code.

## 2. Create the database

1. Open the new Supabase project.
2. Open **SQL Editor → New query**.
3. Open `supabase/01_fresh_install.sql` from this project, copy the entire file and paste it into SQL Editor.
4. Click **Run** once and confirm it completes successfully.
5. Open `supabase/03_whatsapp_channel_gate.sql`, paste the entire file into a new SQL Editor query, and run it.
6. Open `supabase/04_ai_cache_and_planner_day.sql`, paste the entire file into a new SQL Editor query, and run it.

The fresh-install file creates the application tables, chapter list, indexes, base functions, row-level security policies, permissions and the `pdfs`/`assets` storage buckets. It also creates exactly one `public.leaderboard()` function signature, avoiding the old overload conflict. The v6.2 migration adds a shared, authenticated-readable/server-write-only, midnight-expiring cache for reusable topic/chapter AI outputs and aligns planner-related database date operations with the 04:00 Asia/Kolkata planner-day boundary.

Run `01_fresh_install.sql` only on a new, empty OnlyBoards project. The `04` migration is repeatable for the objects it owns and is required for a fresh install and older deployments that do not yet have the v6.2 AI cache/planner-day changes. It does not reconcile unrelated or manually modified schemas.

## 3. Create the first admin account

1. Deploy the app (steps 4–5 below), then open your website and create your own account with email and username.
2. Confirm your email if Supabase email confirmation is enabled, then log in once.
3. Open `supabase/02_make_first_admin.sql` in a text editor.
4. Replace `REPLACE_WITH_YOUR_SIGNUP_EMAIL` with the exact email used for your account. Keep the single quotes.
5. Copy the edited SQL into Supabase → SQL Editor → New query and run it.
6. Log out and log in again. Your account should now have admin access.

Do not make student accounts admins. Keep this file's edited copy private if it contains your email.

## 4. Upload this project to GitHub

1. Extract the ZIP.
2. Open the extracted project folder and select the **contents** inside it.
3. Put those contents at the root of your GitHub repository (do not put the project inside an extra nested folder). If the old repository still exists, reuse it. If you deleted it, create a new repository in the same GitHub account and use that.
4. Preserve the repository's hidden `.git` folder if you use GitHub Desktop. Do not replace/delete `.git`.
5. Commit and push the changes.

If using GitHub Desktop, the commit can be named `OnlyBoards v6.7 syllabus-locked AI assessments`.

## 5. Connect Vercel

1. Open your existing Vercel project, or create a new Vercel project in the same account and import the GitHub repository if the old Vercel project was deleted. Reattach your custom domain in Vercel → Settings → Domains if you use one.
2. Set the production branch to the branch you pushed (usually `main`).
3. In Vercel → Settings → Environment Variables, add/update:
   - `SUPABASE_URL` = the new Supabase Project URL
   - `SUPABASE_ANON_KEY` = the new Supabase publishable/anon key
   - `GEMINI_API_KEY` = your Gemini API key (server-side only; never place it in `config.js`)
   - `SUPABASE_SERVICE_ROLE_KEY` = the project's service-role key (server-side only; required for shared AI-cache writes)
4. Deploy/redeploy.

The browser app reads the Supabase URL/key from `config.js`; the server-side AI route reads the Gemini key, Supabase anon key and service-role key from Vercel's environment. Keep the project URL and anon key in sync. The service-role key must remain only in Vercel environment variables and must never be committed to GitHub or placed in `config.js`.

## 6. Set Supabase authentication URLs

In Supabase → Authentication → URL Configuration:

- Set **Site URL** to your deployed website origin, for example `https://your-project.vercel.app`.
- Add your deployed origin to **Redirect URLs**, including `https://your-project.vercel.app/**`.
- If you use a custom domain, add that origin and its `/**` redirect too.

For Google sign-in, configure the Google provider in Supabase Authentication and add the Supabase callback URL shown there to your Google OAuth client.

## 7. First-launch checks

After deployment:

1. Open the landing page and create/log in to your admin account.
2. Confirm admin access after running `02_make_first_admin.sql`.
3. Open Study Materials, Chapter Analysis, Topic-wise Analysis, Planner, AI Tools and Admin.
4. Confirm the PYQ file loads at `/data/pyq-analysis-2023-2026-preliminary.json`.
5. Create a test student account and verify that a generated planner roadmap and daily plan remain after a page refresh.
6. Test student removal only with a disposable test account.

## PYQ analysis display

- Chapter Analysis: subject → chapter list. Each row shows the number of extracted questions and one easy-to-read horizontal bar. Opening a chapter shows the 2023–2026 year counts.
- Topic-wise Analysis: subject → chapter → topic list. Each topic shows its total and a small four-year trend.
- Maths Basic/Standard and Hindi Course A/B filters are available.
- The bundled archive is still a preliminary extraction. Counts reflect the records actually extracted and tagged; unprocessed scans and untagged questions are not silently guessed into chapters. Hindi source labels are section-level, so those are shown as simple paper sections instead of invented lesson-level counts.
- Each extracted question record counts once. Counts describe this archive and are not official CBSE weightage or a prediction of future papers.

## v6.7 AI Quiz, Mock and study-material changes

- AI Quiz and Mock generate directly from the student's selected subject, optional chapter, optional topic focus and Easy/Moderate/Hard/Mix difficulty. Quiz size is 5, 8 or 10 questions. The timed Mock is validated as a complete 40-mark paper: 10×1, 4×2, 4×3 and 2×5 marks.
- Questions are written in current CBSE board-paper and competency-based styles, guided by the Class X 2026–27 curriculum for the 2027 board examination. They are original practice questions in familiar board formats, not represented as verbatim historical PYQs. The server validates the returned question count and chapter mapping against the supplied current chapter allowlist.
- The assessment generator does not call Google Search, require a live PYQ lookup, read a `pyq_items` question bank, or need a separately uploaded PYQ source. The separate manual PYQ-bank admin tab remains retired. Students can still upload and access reference PYQ PDFs through Study Material → Previous year questions.
- Student-facing AI Quiz/Mock screens contain no research status, research button, source panel or backend-process wording. They only show the selected controls and generated assessment.
- Out-of-syllabus Science chapters (Periodic Classification, Heredity and Evolution, and Electric Effects of Electric Current) and Social Science chapters excluded from the year-end board paper (The Age of Industrialisation and Consumer Rights) are removed from the chapter picker. Current partial-chapter restrictions and map-only areas are also included in the generation instructions.
- Chapter-wise Quiz and Mock lists share the responsive card layout fix. Opening a chapter's AI Mock from Study Material keeps that chapter selected.
- English theory weightage is Section A Reading 20, Section B Grammar and Creative Writing Skills 20, and Section C Literature 40 (80 total). Literature chapters are listed under the combined 40 marks; no unsupported chapter-wise split is invented.
- There is no new database migration. Keep `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and (optionally, for shared AI caching) `SUPABASE_SERVICE_ROLE_KEY` configured in Vercel.

## Deployment files

Keep `vercel.json`, `package.json`, the `api/` folder, the `data/` folder, and all four SQL files. Do not remove `config.js`, `.gitignore`, or the app assets. Do not upload `.env`, service-role keys, or other secrets to GitHub.


## v5.7.1 onboarding visibility fix

The onboarding chapter picker now scopes its button layout styles under `.obcards` so the buttons do not inherit the hidden/absolute-positioned `.fcard` styles used by the flashcard carousel. No database migration is required for this visual fix.


## v5.7.2 onboarding choice isolation

- This supersedes the v5.7.1 CSS-only override: onboarding chapter buttons now use a dedicated `.ob-choice` style instead of the flashcard carousel's `.fcard` class, preventing carousel visibility/position rules from hiding the choices.
- If a subject's chapter list cannot be loaded, onboarding shows the load error and a reload action instead of presenting an empty picker or allowing the student to continue with incomplete planner data.
- The affected planner script and stylesheet use a new cache version. No database migration is required.


## v6.0 planner fill + design layer

- `engine.js`: the roadmap no longer leaves most of each day empty. Chapters now run in a pipeline (the next chapter's learning opens once the earlier chapter's theory, mind map and PYQs are scheduled, while its quizzes and mock keep their gap days), so quizzes and mocks always get scheduled. Up to 4 subjects a day on long days, a fill pass for spare hours, and stable "Revision round" tasks (`rc:<chapter>:<n>`) that use spare time in the weeks before the exam, weakest and highest-marks chapters first.
- `planner.js`: fixed the "Get today's plan" button turning active again after the plan was generated; clearer quota text; today card now shows hours, tasks, subjects, the next task and a Start next task button; new task rows with a time column and subject colours.
- `insight.js`: overall study graph has animated summary counters.
- `tools.js`: AI results without headings are split into numbered cards.
- `v6.css` (new, loaded after `v4.css`): masonry card layout for AI results, planner/task/snapshot/leaderboard visuals and mobile bottom-sheet popups.

No database migration is required.

## v6.1 refinements

- Mistakes: every open mistake gets a fix session; repeated or high-weightage ones also get a Sunday deep revision. Each weakness card now shows the exact slots in the plan, and "Add revision slots" reports what it scheduled.
- Sundays with nothing missed now carry revision rounds of chapters already started.
- Overall study graph: smooth animated lines, 7/14/30/All range, tap any day for its details, pulsing latest point.
- Exam dates pop up once right after the first roadmap build (the Show dates button still works anywhere).


## v6.2 planner, AI cache and quiz/mock update

- Planner task sequencing now interleaves tasks from the day's priority-ranked subjects instead of presenting one long subject block. Subject selection, personalized ranking, carry-over, exam-proximity, chapter dependencies and spaced-revision rules remain intact. The first plan day can run from its calendar-date midnight through 04:00 the following morning; subsequent planner days run 04:00–04:00 Asia/Kolkata. The boundary is applied in the client and in planner-related database operations.
- AI tools now use a shared server-side cache for reusable, non-personal topic/chapter generations (writes require the Vercel-only service-role key) (notes, quizzes, flashcards, mind maps, explanations, mocks and revision sheets). Identical requests can reuse the same result until midnight IST; cache hits do not consume a generation quota. Personal doubts and user-uploaded/pasted document summaries are not shared.
- Each AI tool shows up to six of the current user's generated results as reopenable history cards. The history is scoped per user and per tool, and expires at midnight IST. Reopened results retain the existing PDF download actions.
- Quiz and mock-test screens have clearer progress, answer feedback, timer and section layouts, responsive styling and reduced-motion support. Written mock answers are preserved when the paper redraws after an MCQ choice.

### Upgrade an existing deployment

1. Back up your Supabase database as usual.
2. Open Supabase → SQL Editor.
3. Run `supabase/04_ai_cache_and_planner_day.sql` once. Do **not** run `01_fresh_install.sql` on the existing database.
4. Commit and deploy the updated project files. The app version strings in `app.html` are already bumped so browsers request the new assets.
5. After deploy, verify Planner around 04:00 IST and test one AI generation followed by the same request from another account.


## v6.9 spec-alignment update

Audit of the site against the written product spec (nothing existing was removed):

- **Menu order** kept as: Home, Plan and track, Analyze, Study materials, CBSE, Subjects, AI tools, Help.
- **Chapter → Test section** now lists all four quiz types (Easy, Moderate, Hard, **Mix**). Mix is extra practice; badges and chapter completion still use Easy 85%, Moderate 70%, Hard 60% and the chapter mock 70% (mastery 90%).
- **Planner, "Get today's plan"**: when the student picks 4–5 subjects but the hours cannot give each a fair ~40 minute slice, the app asks (increase hours, or keep the hours and shift the rest to tomorrow/Sunday). The scheduler now honours that choice: Maths, Science and Social Science are kept first, then languages, ordered by the student's priority/weak-okay-strong ranking; before, extra subjects were dropped silently.
- **AI Quiz and AI Mock are now built from real board PYQs.** `api/ai.js` reads the bundled 2023–2026 archive (`data/pyq-analysis-2023-2026-preliminary.json`), picks real questions for the chosen subject/chapter/topic/difficulty, and has the model rewrite each as a fresh practice question of the same concept, pattern and marks. It stays syllabus-locked, never shows a "source" panel, and falls back to direct generation if the archive cannot be read. `vercel.json` now includes `data/**` in the function bundle. Cache key bumped so old cached quizzes are not reused.
- **Hero meter** (home and analytics): sweeping needle with a travelling light-dot, ticks that light up as the needle passes, a marching outer ring, a live needle tremor once settled, number pop with a tier glow, and tap-to-replay. Honours reduced-motion.

No new SQL migration is needed.
- **Task lengths vary**: PYQs, sample papers and revision now scale with chapter marks, difficulty, subject strength and (sample paper) page count; sample papers over 60 min split into sittings.

## v6.9d smart timing and personal pace

- **Human-style estimates**: PYQs, sample papers, mind maps, quizzes (when the admin sets no minutes), notes-only theory and revision all scale with chapter marks (big/small), chapter difficulty, how weak/strong the student feels in the subject, and pace mode.
- **Personal pace**: every finished task stores its base estimate and real time. `planner.js computePace()` builds a smoothed actual/base ratio per task group + subject (then group, then overall) and `engine.js` scales all future tasks by it (trust grows with data; clamped 0.7x–1.6x).
- **Focus timer buttons**: "I finished early" and "Need 15 more minutes" (max 2 extensions). 
- **Anti-cheat**: finish-early unlocks only after 60% of the task time (never under 10 min). Speed-ups count at half weight, only when earned via a real early finish, and are ignored while the student's recent test average is below 60%. Slow-downs count fully. A big deviation (over 125% or under 80% of plan) re-plans the roadmap straight away; today's saved plan stays locked.
- No SQL migration needed (data is stored inside existing plan JSON).


## v7.2 written answers, easy uploads, answer-writing analytics

**Run `supabase/06_written_answers_and_import.sql` once** in Supabase SQL Editor (after 01 to 05). `SUPABASE_SERVICE_ROLE_KEY` is now REQUIRED in Vercel (it is used to read hidden marking schemes and save AI marks). Redeploy after adding it.

- **Admin: easy question upload.** Quizzes/Mocks -> add a set -> the Questions window opens by itself. Upload a PDF or photos of a paper (AI reads it), upload .txt/.csv/.json, or paste text. You get a preview to fix answers, marks and types, then save. Easy sets accept MCQ only; Moderate adds numerical and case-based (all with options); Hard, Mix and mocks also accept written questions. AI can solve questions that have no answer key (you review them). Upload 2 to 4 pages at a time. Past-year papers can be imported as full mocks.
- **Written questions** carry marks, a model answer and optional CBSE marking steps. Students upload a photo/PDF (or type) of their answer.
- **Marking:** strict CBSE step-wise marking by AI. Students see which step lost marks, what they wrote vs missed, tags (missing formula, units, etc.) and tips. Unreadable photos score 0 with a retake tip.
- **AI Quiz** (Moderate/Hard/Mix) now adds 2 written questions; **AI Mock** written sections accept uploads and use the same marking.
- **Analytics -> Answer writing:** chips All / AI quiz / AI mock / Quiz / Mock, an overall AI analysis with tips for the chosen chip, and floating attempt cards that open a detailed popup.
- Photos are compressed in the browser and are not stored; only the AI's transcription and marks are saved.
