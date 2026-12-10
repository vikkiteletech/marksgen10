# v9.3: AI assistant fixes (admin panel)

No SQL to run. No new Vercel variables.

Replace / add these files (same folders), commit, let Vercel deploy, hard refresh (Ctrl+F5):
- admin3.js              (assistant screen: coverage check, Stop buttons, retry, duplicate guards)
- writing.js             (the request helper can now be cancelled and explains timeouts)
- api/_writing.js        (the 40-file cap is gone; the server reports anything it drops)
- app.html               (new script versions, so browsers do not keep the old files)
- tests/adminchat.test.js (optional, 10 new tests)

## What was wrong
1. **66 PDFs became 40.** The server silently cut every quiz/mock import plan to 40 files, while the AI was told the limit was 150, so it said "all 66 included" and the app dropped 26 without telling you.
2. **No way to cancel.** Neither the "Thinking..." wait nor a long run had a Stop button.
3. Found while testing: re-adding the ZIP could create duplicate quiz sets; a temporary "AI busy" error failed the file straight away; a failed question count was treated as "0 questions"; a server timeout showed a cryptic error; the same PDF could be attached twice; "New chat" was allowed in the middle of a run.

## What changed
- Plans hold up to 150 files for uploads **and** quiz imports (same cap). If the AI lists more than the app can use, a warning is shown.
- A yellow bar on the plan always says "X of Y PDFs in your ZIP are in a plan". If some are missing, **Add the remaining N to this plan** plans only those, with your same instruction, in the same card.
- **Stop** while the AI is thinking (also the Esc key). Your message goes back into the box.
- **Stop** while a run is going (top right of the plan card). It finishes the file in progress, nothing is left half-saved, and the same button continues where it stopped.
- Temporary AI "busy"/network errors are retried twice automatically.
- Reading runs 3 PDFs at a time (saving is still one at a time), so 66 files take about a third of the time. If Gemini starts refusing with "busy", set READ_PARALLEL to 1 at the top of admin3.js.
- Duplicate guards: a quiz chapter+level that already has questions comes back un-ticked ("already has 20 questions"); if it is forced anyway, the save is skipped when the same questions are already in the set.
- If a file name clearly names a different chapter than the one the AI picked, the row is marked "please check" and un-ticked.
- A failed question count now stops with an error instead of making the AI think nothing is uploaded.

## To finish the 26 that are still missing
Refresh the page, open Admin > AI Assistant, attach the same ZIP again and send the same instruction. The 40 already imported come back un-ticked; the 26 missing ones are ticked. Tick "Save clean questions straight after reading" and press the Read button.
