# ConceptHub v9.5: guest mode, optional WhatsApp pop-up, new Telegram page

## Deploy in this order
1. **Supabase > SQL Editor:** run `supabase/14_guest_access.sql` once (safe to run twice). It also saves the new bot link and name into your settings.
2. Copy every file in this zip over the same file in your project (new files: `guest.js`, `guest.css`, `tgpage.js`, `tgpage.css`, the SQL file and this note).
3. **Vercel env:** `SUPABASE_SERVICE_ROLE_KEY` must be set (the Telegram bot already needs it). Optional: `GUEST_IP_DAILY_CAP` (default 20 tries per tool per network per day). If you set `TG_BOT_USERNAME`, change it to `YOUR_BOT_USERNAME`.
4. Redeploy. Test in a private window (not logged in).

If you skip step 1, everything still works for logged-in students, and guests simply get "log in" when they try an AI tool and cannot download files.

## What changed
**WhatsApp pop-up**: dismissible (cross, backdrop, "Maybe later"). Shown once per planner day (a day starts at 8:00 AM IST) on the first page a student opens, never while another dialog or a focus session is open, and never again after "Join". It no longer blocks the planner or "Get today's plan".

**Guests can open the app** (no login screen):
- Study material, subjects, videos, quizzes and mocks, PYQ, NCERT solutions, chapter and topic analysis: the first 2 chapters of every subject are open. Everything else is grey with a "Log in" tag; clicking it opens a login / sign-up pop-up with a cross.
- Files not tied to a chapter (sample papers, board PYQ): the 2 newest per subject are open.
- CBSE material and the CBSE blog: fully free.
- Planner, Analytics, Leaderboard (and Account): grey preview with a floating login card and a close button.
- AI tools: 1 try per tool per day. After that, a login pop-up. The server counts this, not just the browser.
- After logging in from a pop-up the student stays on the same page.

**Telegram**: new link `https://t.me/YOUR_BOT_USERNAME` (app, landing page, SQL settings). The in-app Telegram page is rebuilt: animated chat preview, "bot vs website" table, what the bot does, commands, 3 start steps.

## Decisions you may want to change
- Quizzes and mocks: guests see the first 2 chapters but must log in to attempt (they are scored on the server and saved).
- Chapter-wise PYQ and sample papers stay locked for guests (students unlock them by finishing the chapter's theory; guests would otherwise skip that by logging out).
- Paid PDFs need login. Ticking chapters, written-answer marking and the planner need login.
- Locking is a sales funnel, not security: the file list is public, so a determined person can still reach a free file directly. Paid files are still protected by payment approval.
- Guest tries are tracked by a browser id plus a hashed network address. Clearing browser data gives a new id, which is why the network cap exists.
