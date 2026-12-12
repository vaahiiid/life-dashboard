# Life dashboard

A private, single-user dashboard: today's meetings, tasks, workout, job-search steps and bills on one screen, on laptop and phone, with email reminders.

Stack: Next.js (screens) · Supabase, London region (database + login) · Vercel (hosting) · Resend (email, from day 5).

## Status

| Day | What | State |
| --- | --- | --- |
| 1 | Login (only your email), Today page, full database schema | Done |
| 2 | Tasks: edit, priority, reminder time, task list page | Next |
| 3 | Google Calendar feed into Meetings; Job applications page | |
| 4 | Workouts: weekly plan and done log | |
| 5 | Email: 7am digest + reminders | |

## One-time setup (about 30 minutes)

### 1. Supabase (database and login)

1. Sign in at https://supabase.com/dashboard. The free plan allows **2 active projects**. If you already have 2, pause one you do not use (Project settings > General > Pause project), or tell Claude and the tables can go into an existing project instead.
2. New project, name `life-dashboard`, region **London (eu-west-2)**. Save the database password in your password manager.
3. SQL Editor > New query > paste all of `supabase/migrations/0001_init.sql` > Run.
4. Authentication > Users > Add user > your email (tick "Auto confirm").
5. Authentication > Sign In / Providers > turn **off** "Allow new users to sign up".
6. Project Settings > API: copy the **Project URL** and the **anon / publishable key**.

### 2. Vercel (puts it online)

1. https://vercel.com/new > Import the `life-dashboard` repo from GitHub.
2. Environment variables (from `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon / publishable key
   - `ALLOWED_EMAIL` = your email
3. Deploy, then copy the site address (e.g. `https://life-dashboard-xxx.vercel.app`).
4. Back in Supabase > Authentication > URL Configuration: set **Site URL** to that address and add `https://<that address>/auth/callback` to **Redirect URLs**.

### 3. Phone

Open the site on your phone, sign in, then "Add to Home Screen" (Safari: Share button; Chrome: menu).

### 4. Google Calendar (do this now, no code needed)

- Settings > Event settings > **Add invitations to my calendar** = "From everyone". Teams and Zoom invitations sent to your Gmail then appear in Google Calendar automatically, with their join links.
- Settings > (your calendar) > **Event notifications**: add 1 day and 30 minutes, so every meeting reminds you.
- Day 3 needs: Settings > (your calendar) > Integrate calendar > **Secret address in iCal format**. Treat it like a password; paste it only into the dashboard, never into chat or code.

### 5. Resend (email, needed on day 5)

Sign in at https://resend.com and create an API key. Without your own domain, Resend can send only to your own account email, which is all this tool needs.

## Privacy

- Only `ALLOWED_EMAIL` can sign in; every table has row level security.
- Psychology or therapy notes do not go in this tool.

## Run locally (optional)

```
cp .env.example .env.local   # fill in the values
npm install
npm run dev
```
