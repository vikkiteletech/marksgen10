# v8.9: quizzes and mocks open properly, results are saved and reviewable

Replace these files (same names, same folders):
learn.js, insight.js, v8.css, app.html
Add: supabase/11_v8_9_attempt_reviews.sql  (run once in the Supabase SQL editor, after 10)

## What was wrong
- Quiz and Mock rows used a link format the page did not understand, so clicking them only redrew the list.
- Chapter dropdown mock links started a brand new attempt every time.
- The question review box was empty: its rows used the CSS class "rv", which is the scroll-reveal class and starts invisible.
- The result ring was 190px inside a 128px box, so it covered the text.
- Nothing saved the questions of an attempt, so old results could not be reopened.

## What changed
- Quiz / Mock page: tap a row to start. If you already attempted it, a box asks "Attempt again?" (or View last result).
- Every attempt is listed under its quiz/mock as Result 1, Result 2... with date, marks and percentage. Tap one to reopen it.
- Chapter dropdown: Quiz and Mock rows now go to the Quiz / Mock page with that chapter already open. They show best percentage and attempt count.
- Chapter dropdown card re-laid out: roomier, tick buttons under each list, no cut-off text.
- New result screen: compact ring, score / correct / wrong / skipped / time, topic accuracy, question map, and a reviewer with Previous / Next arrows (and the left / right keys). Filter All / Wrong / Right / Skipped. Each question shows your answer, the correct answer and the explanation.
- After submitting, the address changes to the saved result, so a refresh shows the result and never starts a new attempt.
- Analytics > Quiz and mock results: rows open the chapter's mock page and show attempts.
- Planner "Open quiz / Open mock" links work again (they used the same broken format).

## Notes
- Without the SQL, everything above works except full review for new attempts. With it, each new attempt saves all its questions (right, wrong, skipped).
- Attempts taken before this update have no saved questions. Reopening them shows the questions you got wrong or skipped (from your saved mistakes).

## v8.9b: written questions in the result overview
- Written questions now appear in the question map, the counts (Wrong / Skipped) and the reviewer with the MCQs. A written answer you did not upload shows as Skipped; marked ones show Right, Partly right or Wrong with their marks.
- Each written card shows the step-wise marking, what cost marks and the model answer. The full written panel is still below.
Only learn.js and app.html changed from the first v8.9 zip.
