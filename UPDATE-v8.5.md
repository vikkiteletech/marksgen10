# v8.5: sample papers are whole-subject, smarter uploads

Replace these files in your repo (same names, same folders):
app.js, admin.js, learn.js, planner.js, v8.css, app.html

No Supabase / SQL change is needed.

What changed
- Sample papers, mock tests and the CBSE documents never take a chapter (admin form hides the field and saves it empty).
- Upload form now follows the type: only the fields that type needs are shown, with a hint and a "Saved as" line.
- Per-file subject / chapter / year overrides on each row; adding files appends instead of replacing.
- Blocks a PYQ without a year, warns on duplicates, warns when a chapter file has no chapter.
- Manage files: filters (type, subject, search), a Scope column, and a one-click fix for old chapter-linked sample papers.
- Students: sample papers show on the subject page (newest year first); the chapter Practice step no longer has a sample-paper row.
- Planner onboarding no longer asks about sample papers per chapter.

## v8.6 (material lists)
- Type pages (Notes, Mind map, Sample papers...) no longer show a type switcher or a sort box.
- They show the filter that type really has: chapter (chapter-wise types) and/or year. Sample papers: year only.
- Notes page now also lists Handwritten notes. Cards show the chapter name for chapter-wise files.
- Blog: removed the Newest/Oldest box.
No Supabase change.
