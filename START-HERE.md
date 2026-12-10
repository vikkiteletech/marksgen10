# OnlyBoards: the update (rebrand + Telegram v10), against your current repo

This zip holds ONLY the files that differ from the zip that is on your repo now. Copy them over the repo, keeping the same folders, then follow the steps. `config.js` is not in the zip, leave yours as it is.

## What changed
1. **Brand**: ConceptHub is now **OnlyBoards** everywhere students see it: landing page, app, login screens, About page text, guest welcome, Telegram bot messages, bot description, AI assistant prompt. Tagline: *everything you need for boards, and every step to master it*. Logo letter C became O (landing page, favicon, bot mock). The bot link is now `https://t.me/YOUR_BOT_USERNAME` (the app falls back to it even if the database still has the old link).
2. **Telegram v10**: daily quiz poll, revisions, 9 PM nudge, Sunday report, doubts in chat, subject alerts, inline search, payment-approved message, new-PDF alerts, a downloads library, and Mini App guest mode. Every PDF downloaded on the website or Mini App is also sent to the student's Telegram chat.
3. Not renamed on purpose: internal names, folder and repo names, database table names, old `UPDATE-*.md` notes, and cache keys. Changing them would only risk breaking things.

## Step 1: Supabase (SQL Editor, run in this order)
Your database should already have files 01 to 14. If you never ran `13_telegram.sql` or `14_guest_access.sql`, run those first.
1. `supabase/15_telegram_v10.sql`
2. `supabase/16_onlyboards_rebrand.sql` (sets the new bot link, swaps the old name in your saved About/Contact/Privacy/Terms/Refund texts, updates one point-history sentence)

Both are safe to run twice. They delete nothing.
Optional, in the `settings` table: `tg_banner_url` = link of a 1280x640 image (shown on `/start` and the morning card), and `tg_auto_pdf_alerts` = `yes` (announce new PDFs).

## Step 2: BotFather (@YOUR_BOT_USERNAME)
- Copy the **token** of YOUR_BOT_USERNAME (BotFather > /mybots > YOUR_BOT_USERNAME > API Token).
- `/setinline`, choose the bot, placeholder "search a PDF" (only for inline search).
- Optional: `/setuserpic` to give the bot your new logo, `/setname` to show "OnlyBoards".
The setup script in Step 4 sets the description, short description, commands and Mini App button for you.

## Step 3: Vercel (Project > Settings > Environment Variables), then Redeploy
Change these:
| Variable | New value |
|---|---|
| `TG_BOT_TOKEN` | the token of **YOUR_BOT_USERNAME** (the old bot's token must go) |
| `TG_BOT_USERNAME` | `YOUR_BOT_USERNAME` |

Leave these as they are: `TG_WEBHOOK_SECRET`, `CRON_SECRET`, `TG_ADMIN_IDS`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SITE_URL`, `GUEST_IP_DAILY_CAP`. No new variables are needed.
Order: push the files to git, add/change the two variables, then **Redeploy** the latest deployment (variables only apply to a new deployment).

## Step 4: Command line, once, on your computer (inside the project folder, Node 18+)
```
node scripts/tg-setup.js <NEW_BOT_TOKEN> <YOUR_TG_WEBHOOK_SECRET> https://your-site.com
```
Use the same secret you already have in Vercel. At the end it prints the webhook and any "Last error". Then open @YOUR_BOT_USERNAME and send `/start`.
Check your own tests if you like: `npm test` (127 should pass).

## Step 5: retire the old bot (YOUR_OLD_BOT_USERNAME)
Its webhook would otherwise keep sending updates to your site. Run once (put the OLD bot's token in):
```
curl "https://api.telegram.org/bot<OLD_BOT_TOKEN>/deleteWebhook"
```
Old students keep their link: it is stored by their Telegram id, so once they press Start in @YOUR_BOT_USERNAME they are linked again with the same account, streak and reminders. Until they do, the bot cannot message them (those rows show as "blocked" in `/stats` and switch back automatically). Tell them in your old channel or WhatsApp to start the new bot.

## Step 6: cron-job.org
Nothing to change: same URL and same `x-cron-secret`. It must still run every minute (the daily quiz, nudges and payment messages depend on it).

## Step 7: by hand in other dashboards (not in code)
- **Supabase > Authentication > Email Templates** (and **SMTP sender name** if you set one): replace the old name in the login/confirm emails, so students see OnlyBoards in the "email me a login code" message.
- **Google Cloud Console > OAuth consent screen**: change the app name to OnlyBoards (shown on "Continue with Google").
- **Only if you buy a new domain**: add it in Vercel > Domains, set `SITE_URL` to it, add it in Supabase > Authentication > URL Configuration (Site URL and Redirect URLs), add it to Google OAuth's authorised URLs, then re-run Step 4 with the new address.
- Optional: rename the Vercel project and GitHub repo (cosmetic only).
- Your WhatsApp channel / Telegram community names and blog posts that you wrote by hand still say the old name until you edit them.

## Check on your phone
1. Website: name, logo letter, tab title and "About us" show OnlyBoards.
2. @YOUR_BOT_USERNAME: `/start`, More, Practice, `/quiz`, type a doubt, send a photo of a question.
3. Open the Mini App from an account that is not linked: it opens as a guest. Download a free PDF: it arrives in the chat and shows in `/downloads`.
4. Download a PDF on the website while logged in and linked: same result.
5. Approve a test payment: the student gets "Payment approved".

## Honest limits
Tested with 127 automated tests against a fake Telegram and fake Supabase (not real Telegram, Supabase, Gemini, or a browser). Message effect ids (fire, party) are from memory: if one is wrong the message still sends without the animation. Weekly report shows this week's rank (no "rank change", the database has no last-week snapshot). Details of every Telegram v10 rule are in `TELEGRAM-SETUP.md`.
