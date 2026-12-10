# v9.2: AI assistant in the admin panel (admin only)

No SQL to run. No new Vercel variables (it uses the GEMINI_API_KEY and Supabase keys you already set).

Replace / add these files (same folders), commit, let Vercel deploy, hard refresh:
- admin3.js            (NEW)
- admin.js             (adds the "AI Assistant" tab, second in the Admin panel)
- admin2.js            (small hook so held-back questions open in the normal question editor)
- app.html             (loads admin3.js)
- api/_writing.js      (new admin-only "adminchat" route; quiz/mock PDF import now accepts a PDF up to about 3 MB, it was about 1.7 MB)
- tests/adminchat.test.js (optional)

## What it does
Admin panel > AI Assistant. Attach a ZIP (or PDFs), say where things go, check the plan card, press the button.
1. Upload: "These are Maths notes, one PDF per chapter" -> it maps every PDF to type / subject / chapter / year, shows an editable table, then uploads them (same rules as Upload file: a chapter is never added to a Sample paper, PYQ needs a year, duplicates are not ticked).
2. Quizzes and mocks: attach question-paper PDFs, say "these are Easy quizzes for Science chapters". It reads each PDF with AI, fills the empty set for that chapter/level (or makes a new one) and saves the clean questions. Questions it is unsure about, or that have no answer key, are held back and open in the usual review editor.
3. Questions: "what is missing for Maths?", "which chapters have no quiz?", "which sets have no questions?", "how many files by type?". Counts come from the database, not from the AI.
4. Fix a file: "change the year of Sample Paper 2 to 2025".

## Safety
- The server checks is_admin before it calls Gemini, so students cannot use it.
- The AI only returns a plan. Nothing is saved until you press the button. It cannot delete anything.
- Uploads run in your browser with your own admin login, so the database rules decide what is allowed.
- File names and site data are treated as data, never as instructions.

## Limits
- It decides from folder and file names plus your words (it does not open each PDF to read it). Name files clearly, or tell it the rule.
- Anything it is unsure about is marked "please check" and is not ticked.
- Quiz/mock PDFs over about 3 MB must be split. Up to 150 PDFs per upload plan, 300 per ZIP.
- Storage plan limits still apply (the free Supabase plan refuses files over 50 MB).
