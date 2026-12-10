# OnlyBoards × Telegram: setup guide (v9.4)

Your website **is** the Telegram Mini App. The same `app.html` opens inside Telegram, students are logged in automatically, and a small bot handles quick commands, reminders, PDFs and broadcasts in chat.

```
 Student in Telegram
   ├─ taps "OnlyBoards" menu button / Open App  ──►  your website /app  (Mini App, same code as the site)
   │                                                   └─ /api/tg-auth  ◄─ checks Telegram signature, logs the student in, links accounts
   └─ chats with the bot (/today, /pdfs, /rank ...) ─►  /api/tg-webhook ─► reads your Supabase tables
                                                       /api/tg-cron    ─► reminders + broadcasts + website alerts (called every minute)
```

Everything runs on what you already have: **Vercel + Supabase + GitHub**. No VPS, no new server.

---

## What is new in the ZIP

| File | What it is |
|---|---|
| `supabase/13_telegram.sql` | **NEW** tables `tg_users`, `tg_broadcasts` + referral/leaderboard functions. Run once. |
| `api/_tg.js`, `api/_tgbot.js` | **NEW** bot logic (private helpers, not public URLs) |
| `api/tg-webhook.js` | **NEW** receives chat messages from Telegram |
| `api/tg-auth.js` | **NEW** Mini App login + account linking |
| `api/tg-cron.js` | **NEW** reminders, broadcast queue, alert forwarding |
| `telegram.js` | **NEW** Mini App behaviour (auto-login, linking, back button, downloads, Shop and Premium pages) |
| `scripts/tg-setup.js` | **NEW** one command that connects the bot to your site |
| `tests/telegram.test.js` | **NEW** 16 tests (`npm test`) |
| `app.html` | **CHANGED** loads Telegram's script + `telegram.js` before the app starts |
| `app.js` | **CHANGED** one line: adds **Shop** and **Premium** to the sidebar menu |
| `vercel.json` | **CHANGED** time limits for the 3 new functions |

Nothing else in your site is touched. `config.js` stays yours.

---

## Step 1: Create the bot (2 minutes)

1. In Telegram open **@BotFather** → send `/newbot` → give a name and a username ending in `bot`.
2. BotFather sends a **token** like `123456789:AAH...`. Keep it secret (it is a password).
3. ⚠️ **Use a NEW bot for testing.** If you put the token of a bot that already runs somewhere else (for example your old VPS bot) into this setup, Telegram switches that old bot off, because one bot can only be connected one way at a time.

Optional: in BotFather `/setuserpic` to add your logo.

## Step 2: Database

1. Supabase → **SQL Editor → New query**.
2. Paste all of `supabase/13_telegram.sql` → **Run**. (Safe to run twice.)

## Step 3: Put the files on GitHub

1. Copy the ZIP's files into your repo **keeping the same folders** (`api/`, `supabase/`, `scripts/`, `tests/` and the root files). Overwrite `app.html`, `app.js`, `vercel.json` when asked.
2. Commit and push. Vercel starts deploying. (It will fail the Telegram parts until Step 4, that is fine.)

## Step 4: Vercel environment variables

Vercel → your project → **Settings → Environment Variables**. You already have `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`. **Add:**

| Name | Value |
|---|---|
| `TG_BOT_TOKEN` | the token from BotFather |
| `TG_WEBHOOK_SECRET` | make up a long random text, 20+ letters/numbers (only `A-Z a-z 0-9 _ -`) |
| `CRON_SECRET` | another long random text |
| `SITE_URL` | your site with https, no slash at the end, e.g. `https://yourdomain.com` |
| `TG_BOT_USERNAME` | bot username without @, e.g. `OnlyBoardsBot` |
| `TG_ADMIN_IDS` | *(optional)* your Telegram numeric ID (get it from **@userinfobot**). Several IDs: separate with commas. Logged-in website admins are admins in the bot too. |

Then **Deployments → ⋯ → Redeploy**.

## Step 5: Connect the bot to your site

On your computer (Node 18+ installed), open a terminal in the project folder:

```
node scripts/tg-setup.js YOUR_BOT_TOKEN YOUR_TG_WEBHOOK_SECRET https://yourdomain.com
```

You should see a list of `OK` lines. It sets the webhook, the command list, the blue **OnlyBoards** menu button (opens your Mini App) and the bot description. Run it again whenever you change your domain.

## Step 6: The scheduler (reminders and broadcasts need this)

Vercel's free plan can only run a job once a day, so use a free pinger:

**Option A: cron-job.org (easiest)**
1. Make a free account at cron-job.org → **Create cronjob**.
2. URL: `https://yourdomain.com/api/tg-cron` · Schedule: **every 1 minute**.
3. Advanced → Request method **POST** → add a header: name `x-cron-secret`, value = your `CRON_SECRET`.
4. Save. Open the job's history: status should be `200`.

**Option B: inside Supabase (no outside service).** Enable the `pg_cron` and `pg_net` extensions, then run the commented block at the bottom of `13_telegram.sql` after filling your domain and secret.

## Step 7: Settings in your admin (website)

These live in the `settings` table (Admin → Settings, or Table Editor):

| Key | Used for |
|---|---|
| `telegram_url`, `whatsapp_url`, `instagram_url`, `youtube_url` | the **/community** buttons (and your site footer). Empty ones are hidden. |
| `bot_username` | your bot's username (website's Telegram page uses it) |
| `tg_ref_points` | points a student earns per friend who joins (default `5`) |
| `tg_ref_max` | most referral rewards one student can earn (default `50`, stops farming) |
| `tg_auto_alerts` | set to `yes` and every alert you publish on the website is also sent to all bot users. Default `no`. |

## Step 8: Test it (5 minutes)

1. Open your bot → `/start`. You should see the welcome message and the menu.
2. Tap **Open OnlyBoards App**. The website opens inside Telegram. Log in with **email + password** (Google sign-in is blocked by Google inside Telegram; the button is hidden there).
3. A few seconds after login you see **"Telegram linked ✅"**, and the bot sends "Linked!" in chat.
4. Close the Mini App and open it again: you are **logged in automatically**.
5. In chat: `/today`, `/pdfs`, `/rank`, `/me`, `/exam`, `/news`, `/community`, `/refer`, `/shop`, `/premium`, `/reminders`.
6. Reminders: link on, then in the bot `/reminders` → pick 8 AM → at that hour the cron sends the checklist.
7. Admin: `/stats`, then `/broadcast Hello students` → preview → ✅ Send.

---

## How things work

**Linking.** The first time, a student logs in inside the Mini App. The app sends their Telegram signature and their website login to `/api/tg-auth`, which verifies both and stores `telegram id ↔ student account`. After that, opening the Mini App logs them in with no password. One Telegram = one account (`/unlink` to switch).

**Commands (all in chat, all read your live data).**
`/today` task checklist · `/pdfs` and `/search words` study material (sent as a file here; paid PDFs only after your payment approval, same rule as the site) · `/rank` · `/me` · `/exam` · `/news` (website alerts + latest blog) · `/community` · `/refer` · `/shop` · `/premium` · `/reminders` · `/app` · `/unlink`.

**Planner reminders.** After linking, a student gets a **8 AM** plan and a **8 PM** pending-tasks nudge by default. They change or stop it with `/reminders`. Times use India time and the same 8:00 AM planner-day rule as your database.

**Tasks are read-only in chat.** On purpose: your planner proves a task is done with the focus timer on the server. Ticking from chat would bypass it, so the bot shows the checklist and a button to open the planner.

**Broadcast.** `/broadcast Your message` (admin only) shows a preview and asks before sending.
- Button: `/broadcast New PDF is up! | Open app | https://yourdomain.com/app`
- Only linked students: `/broadcast -linked ...` · Only premium waitlist: `/broadcast -waitlist ...`
- HTML works: `<b>bold</b>`, `<i>italic</i>`, `<a href="...">link</a>`.
- Large lists are sent in the background (about 20 messages a second); the cron finishes it.
- People who blocked the bot are skipped and marked automatically.

**Referral.** `/refer` gives each student a personal link. When a friend opens it, starts the bot and links their OnlyBoards account, the inviter gets `tg_ref_points` on the leaderboard (once per friend, capped by `tg_ref_max`).

**Shop.** `/shop` lists your paid PDFs. **Buy** opens the PDF page in the Mini App (your existing QR/UPI + admin-approval flow). `/shop` → **My purchases** shows pending/approved, and approved PDFs download in chat. The website also has a **Shop** page now.

**Premium.** `/premium` and the website's **Premium** page say "Coming soon" with a **Notify me** waitlist. When you launch: `/broadcast -waitlist Premium is live! | Get it | https://yourdomain.com/app?p=premium`.

---

## v10 additions (run `supabase/15_telegram_v10.sql` first)

| Feature | How it works | Where you control it |
|---|---|---|
| **Banner photo** on `/start` and the morning card | Upload a 1280x640 PNG/JPG anywhere public (https) and paste its link into the `settings` table: key `tg_banner_url`. Empty = plain text. | Supabase > `settings` |
| **Daily quiz** | A native Telegram quiz poll from your `qbank` (weak subject first, never repeats). Default 5 PM for newly linked students. `/quiz` or the "1 quick question" button gives it any time (one per day). | Student: `/reminders` |
| **Revisions due** | 4 PM IST: "N revisions due today", read-only. | Student: `/reminders` |
| **9 PM nudge** | One message at most: streak at risk and/or "N pts behind @name". Also a once-a-day "whole plan done" cheer. | Student: `/reminders` |
| **Sunday report** | 7 PM IST: study time, tasks done, weekly rank, weakest chapter. | Student: `/reminders` |
| **Doubts in chat** | Any sentence (8+ characters) or a photo is answered by the same AI as the website, with the same free limits. Unlinked students are guests (1 try per day); when it ends the only button is **Log in or sign up**. | Nothing to set |
| **Subject alerts** | `/subjects`. Broadcast to one subject: `/broadcast -subject maths New PYQ!` (also `-linked -subject sst ...`). | Admin chat |
| **Auto alerts for new PDFs** | Set `tg_auto_pdf_alerts` = `yes` in `settings`. Announces new visible PDFs to students who picked that subject (CBSE circulars, date sheets etc. go to everyone). The first run only records "now"; it never announces old files. | Supabase > `settings` |
| **Payment approved message** | When you approve a payment on the website, the student gets a message with a **Download now** button within a minute. | Automatic |
| **Inline search** | In any chat type `@yourbot quadratic` to share a free PDF. Turn on in BotFather: `/setinline` > pick your bot > placeholder text. | BotFather |
| **Downloads library** | Every file downloaded from the website or the Mini App is also sent into the student's Telegram chat, and `/downloads` lists and re-sends them. Students can turn it off there. | Student: `/downloads` |
| **Mini App guest mode** | Students who are not linked open the Mini App as guests (same limits as the website). Free AI tries are counted by browser, network and the verified Telegram id. | Automatic |

After deploying: re-run `node scripts/tg-setup.js ...` once. It adds `poll_answer` and `inline_query` to the webhook and refreshes the command list.

---

## If something does not work

| Problem | Fix |
|---|---|
| Bot does not answer | Run `node scripts/tg-setup.js ...` again; at the end it prints the webhook and the **Last error**. Check the Vercel deployment finished after you added the env vars. |
| `Last error: 401` | `TG_WEBHOOK_SECRET` in Vercel differs from the one you passed to the setup command. Make them identical, redeploy, run setup again. |
| Mini App opens the landing page or is blank | Make sure `SITE_URL` is your real https domain and the menu button points to `/app`. Re-run the setup command. |
| Reminders/broadcast never go | The scheduler (Step 6) is not running or its `x-cron-secret` is wrong. Open cron-job.org history; you want status 200. |
| "Server is not configured yet" | A Vercel env var is missing (`TG_BOT_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`). Add it and redeploy. |
| Old bot stopped working | You reused its token (see Step 1). Create a new bot, or move that bot fully to this setup. |
| Student sees "linked to a different account" | They must send `/unlink` in the bot first, then log in again in the app. |

## Security notes
- `TG_BOT_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` live only in Vercel. Never in `config.js` or GitHub. If a token leaks, create a new one in BotFather (`/revoke`) and update Vercel.
- The two new tables have no browser access at all (row-level security on, no policies). Only your server touches them.
- Telegram's signature on every Mini App login is checked with HMAC and expires after 24 hours.

## Tests
`npm test` runs your old tests plus the Telegram tests (v10 added 27 more: quiz, nudges, doubts, downloads, guest limits). The first 16 cover (signature check, planner-day boundary at 08:00 IST, reminders sent once a day, broadcast, referral reward once, paid-PDF lock, account linking).
