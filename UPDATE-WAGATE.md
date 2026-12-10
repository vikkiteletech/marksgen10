# WhatsApp download pop-up + blue tick (wagate v2)

Files changed: `wagate.js`, `app.html` (cache key wg1 -> wg2), `tests/wagate.test.js` (new).

## Why it did not work
`wagate.js` used `D`, `A`, `modal`, `closeModal`, `tt`, `$`, `esc`, `sb`, `waGet` as if they were global. They are private
inside the other files, so on a download click the script blocked the download and then crashed while building the pop-up.
Result: nothing happened. Now everything is read from `window.CH`.

## Run once in Supabase SQL Editor (if not already run)
1. `supabase/03_whatsapp_channel_gate.sql`
2. `supabase/20_wa_verify.sql`

## Behaviour
- 1st download: pop-up with only "Join now and download" (cannot be closed). Opens the channel, then the download starts.
- 2nd download onwards: "Open WhatsApp channel", "I already joined", and "Stop this pop-up: get a blue tick".
- Blue tick: phone number, an OTP made by the database, animated digits, verify. After that no more pop-ups,
  and a blue tick shows next to the username on the leaderboard and the Account page.
- Covers PDF download, bundle download, AI result download and study-plan download.
