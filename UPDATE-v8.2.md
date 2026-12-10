# v8.2: Analytics on server-verified numbers

Run order on an existing project: `08_v8_1_operational_day_and_security.sql` (skip if already run), then `09_v8_2_analytics.sql`. Each once; both are safe to run twice. Do not run `01_fresh_install.sql`. No new Vercel variables. Redeploy and hard refresh.

## What changed
- **Top of Analytics: "Your last 3 days"**: three swipeable cards (arrows on desktop, swipe on phones) with date, planner-day number, Live/Final tag, tasks done and timer hours vs planned. Tapping opens a modal on the same page with: planned vs logged time, where time went (completed / partly done / moved with later / missed or still to do, plus time by learning, practice, tests and revision), a coach note written only from that day's numbers, and time per chapter (running total plus what that day added).
- **Numbers**: come from `analytics_days()` (new, server side). Study time is only what the stopwatch really ran. Planned time is never counted as studied, and a missed task with no timer contributes 0. Today updates live; at 8:00 AM a day is frozen. Snapshots saved in the older format are upgraded once, from the same closed inputs.
- **Weekly report**: page back and forward through weeks; shows the week range, how many days had a plan, and warns when it is a partial week or today is unfinished. Planned vs achieved for tasks, minutes and each work type; quiz and mock average (counted attempts only); tasks carried forward.
- **Overall graph and "Your days at a glance"**: use the same server numbers; the graph labels hours as timer hours, separate from planned hours.
- **Quiz and mock results list**: filter by subject and by result (below minimum, not attempted, qualified, mastered).

## Honest limits
If the server call fails, the page says so and falls back to this device's copy. Personal to-dos and untracked time are not measured, so they are not shown. Chapter-by-chapter filtering of the results list is not added (rows are grouped by chapter order). The Weakness & Improvement centre, leaderboard redesign and admin tools are unchanged in this update.
