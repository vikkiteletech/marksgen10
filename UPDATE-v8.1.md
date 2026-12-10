# Updating an existing ConceptHub (already on v8) to v8.1

1. **GitHub**: replace the repository contents with this ZIP (keep the hidden `.git` folder). `config.js` is unchanged.
2. **Supabase** → SQL Editor → paste all of `supabase/08_v8_1_operational_day_and_security.sql` → Run **once** (running it again is harmless). Do **not** run `01_fresh_install.sql`. You do not need to run `07_planner_8am_next_day.sql` again.
   - Replaces `planner_active_day()` with a strict 08:00 IST rule (the 07 version only worked if yesterday already had a plan).
   - Adds: server-side focus timer, verified task completion, 2-escapes-per-day limit, admin unlock approval with audit log, one-plan-per-day (`plan_create`), frozen daily snapshots, de-duplicated points (+10 / +1 / +0.5 / missed once), theory gate for practice PDFs, quizzes and mocks, assessment sessions (server deadline, one attempt per submit), `attempts_allowed`, playlist `parts`.
   - Existing rows are kept. Duplicate old unlock rows for one task/day are marked `superseded`.
   - What students will notice: PYQ / sample papers / quizzes / mocks of a chapter stay locked until Notes or a video is ticked (setting `theory_gate` = `core` default or `all`); unlocks cannot be forged from the browser; points follow verified completions.
3. **Vercel**: no new environment variables. Redeploy (a push to GitHub does it).
4. **Browsers**: hard refresh (Ctrl+Shift+R; on phones clear site data). Script/CSS versions were bumped.
5. **Verify** in SQL Editor: `select public.planner_clock();` and `select policyname from pg_policies where tablename='unlocks';` (expect only `unlocks_read`).

## Rollback
Redeploy the previous ZIP. To restore the 07 behaviour run the `planner_active_day()` body from file 07 again. New tables can stay unused.

## Known limitations
Roadmaps and daily plans are still generated in the browser (the server validates, freezes and verifies completion, but does not generate them). Beyond-one-week plan days are hidden in the UI but stored in the student's own planner row. Browser notifications only work while the site is open. The Analytics, leaderboard visual, admin bulk-import and CBSE blog parts of the spec are not part of this update.
