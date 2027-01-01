# Better Me

A private app for 2027: two minutes in the morning, two at night, habits,
reading, a planner for the whole year, and reminders that reach your iPhone.
It installs from Safari to the Home Screen and also works on a Mac.

React, TypeScript and Tailwind, with one Cloudflare Worker serving the app,
the API, the database and the every-minute reminder job.

## The edition inside Claude

`npm run build:claude` makes the whole app into one page, `dist-claude/index.html`,
which Claude can host privately as an artifact. No Cloudflare account is needed.
`src/lib/claude.ts` answers the API's requests from the page's own database, with
the same encryption, so Claude stores the journal but can't read it.

On a computer it can be installed as an app from the Claude desktop app, and
then sends its own notifications while it runs (`src/lib/desktop.ts`).

Elsewhere it can't send notifications, and nowhere can it lock with Face ID or
open offline. Its Reminders screen saves the reminders as a calendar file instead. To move between editions,
use Profile → Full backup (JSON) in one and Restore in the other.

The page needs these capabilities declared: `db`, `user`, `downloads`,
`dictation`, `desktop`, and `ui` with `claims: "all"`.

## Put it online

You need a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.
Open **Workers & Pages** there once, so that it gives you a `workers.dev`
address. Then use either way.

**From GitHub** (no computer needed)

1. In Cloudflare, go to My Profile → API Tokens → Create Token. Start from the
   "Edit Cloudflare Workers" template and add the permission
   **Account → D1 → Edit**.
2. In this repository, go to Settings → Secrets and variables → Actions. Add
   `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (the account ID is on the
   Workers & Pages page).
3. Merge to `main`, or run the **Better Me** workflow on `main` from the
   Actions tab. The address is printed at the end of the deploy step.

**From a Mac** with Node 22 or later

```bash
cd better-me && npm ci && npx wrangler login && npm run deploy
```

**Open the address straight away and create your account.** The first person to
sign up owns the app, and sign-up then closes. To rule out anyone getting there
first, set a code with `npx wrangler secret put SIGNUP_CODE --name better-me`.

## Install it on an iPhone

Needs iOS 16.4 or later for notifications.

1. Open the address in **Safari**.
2. Tap **Share**, then **Add to Home Screen** (you may need to scroll or tap
   More). If you see **Open as Web App**, leave it on. Tap **Add**.
3. Open **Better Me from the Home Screen**, not from Safari, and sign in.
   The Home Screen app has its own storage, so sign in there even if you
   already did in Safari.
4. Go to **Profile → Times and quiet hours**, turn on **Notifications on this
   device**, and tap **Allow**.
5. Tap the **test** button on the same screen, then lock the phone.

If nothing arrives, look at Settings → Notifications → Better Me and at
whether a Focus is on.

On a Mac: Safari → File → Add to Dock, or just open the address.

## What the server can and can't see

Journal entries, answers, habits, goals, reading and planner notes are encrypted
on your device before they are sent. The key comes from your password, which
never leaves the device.

The server can see your email address, reminder times and their wording, which
reminders are already done, when a planner event with a reminder is due, and the
daily note from Claude if you use one. It needs those to send a notification while
your phone is asleep. Notification text also passes through Apple, encrypted.

- **If you forget your password and lose the recovery code, the journal cannot
  be recovered by anyone.** Save the code when it is shown.
- Face ID is a lock on the app's door, not extra encryption.
- No AI service, advertising or analytics. Summaries and observations are
  worked out by rules on the device.
- Don't write anything that identifies a patient. The app says this too, but it
  can't check.
- Exports (JSON, CSV, PDF) are **not** encrypted. Keep them somewhere safe.

## A daily note from Claude

Profile → **A daily note from Claude** creates a key that can do one thing:
leave a short note on Today. It can't read anything.

```
POST /api/note
Authorization: Bearer <key>
{"date": "2027-01-02", "text": "…", "author": "…", "reflect": "…"}
```

Keep the key in a credential store. Don't put it in a prompt or in this repository.

## Decisions that look like mistakes

- **iPhone notifications have no Snooze button.** iOS doesn't show action
  buttons for web apps. Tapping the notification opens a sheet with do it,
  snooze and skip.
- **The day starts at 4 AM**, so an entry after midnight belongs to the day
  you just had. Change it in Profile.
- **Typing also goes to `localStorage`** for a moment. IndexedDB can't finish
  a write while the app is being closed, and the last sentence used to be lost.
- **Only habits in use are counted.** Averaging in all 37 made a good week
  look like 5%.
- **Dictation may be missing in the installed app**, depending on the iOS version.
  The microphone on the iPhone keyboard always works.
- **A reminder more than 45 minutes late is dropped**, not sent late.

## Work on it

```bash
npm ci
npm run dev      # http://localhost:8787, with a local database
npm test         # rules for reminders, dates, encryption and merging
npm run e2e -- server          # the real Worker and database
NODE_PATH=$(npm root -g) npm run e2e   # everything; needs Playwright + Chromium
```

`npm run e2e` uses whatever is in `dist/`, so run `npm run build` and
`npm run build:claude` first.

| Path | What it is |
|---|---|
| `shared/` | Time zones and the reminder plan, used by both sides |
| `worker/` | API, scheduler, and Web Push written by hand |
| `src/lib/` | Encryption, storage, sync, statistics, exports |
| `src/screens/` | The screens |
| `migrations/` | The database. Add a file; never edit one already deployed |
| `scripts/art.mjs` | Draws the icon and the splash screens |
