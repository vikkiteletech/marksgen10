# v8.7: upload form fixed, three clear scopes, bug sweep

Replace these files in your repo (same names, same folders):
admin.js, app.js, learn.js, study.js, home.js, v8.css, app.html, index.html

No Supabase / SQL change is needed.

## The Chapter box
- The chapter list is fetched again straight from the database if it is empty, so the box can no longer stay blank.
- If a subject really has no chapters, the form says so and shows a "Reload chapters" button.
- The Subject / Chapter / Year boxes have a minimum width, so they never shrink to a sliver.
- app.html and index.html carry new ?v= numbers so browsers and the CDN pick up the new files together.

## Three scopes (the Type list is grouped)
- Chapter-wise (subject + chapter): Notes, Handwritten, Mind map, NCERT solutions, Question bank, PYQ.
- Whole subject (no chapter): Sample papers, Mock test.
- Whole class / CBSE (no chapter, subject optional or none): Circular, Date sheet, Announcement, Syllabus, CBSE sample paper, CBSE question bank, Marking scheme, Document.
- A coloured badge on the form shows the scope of the chosen type. The "Saved as" line spells out what will be stored.

## Upload fixes
- A failed upload can no longer leave the button stuck on "Uploading".
- Pinning happens only after the file is really saved (before, a failed file could remove the old pin).
- Page counts fill in without redrawing the list, so typing a title is not interrupted.
- Only PDFs are accepted from the picker too; files over 50 MB get a warning; negative prices and wrong years are blocked in the edit window as well.
- Duplicate check now includes the chapter.

## Manage files
- New Scope filter (chapter-wise / whole-subject / whole-class) and "Needs attention" (no chapter yet, no year, no subject, chapter from another subject, old chapter-linked sample papers).
- Delete removes the database row first, then the PDF (before, a refused delete could leave a row with no file).
- Hide/Show reports errors. Downloads never shows "undefined".
- The Type filter uses the same grouped list.

## Student side
- Chapter-wise NCERT solutions and Question banks now show inside the chapter (Practice step). They were uploadable but never appeared there.
- Subject snapshot and the Study hub list NCERT solutions and Question bank.
- PYQ page shows the chapter of chapter-wise PYQs.
- CBSE material page: filter by type, newest first, shows subject and year.
- Search no longer matches the word "null" for files without a subject.
- Landing-page file count now skips all CBSE document types.
