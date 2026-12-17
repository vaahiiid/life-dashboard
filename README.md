# Life dashboard

A private, multi-user dashboard. Anyone can sign up and gets their own account; nobody can see anyone else's data. Each user gets today's meetings, tasks, workout, job-search steps and bills on one screen, on laptop and phone, with email reminders.

Stack: Next.js (screens) · Supabase, London region (database + login) · Vercel (hosting) · Resend (email, from day 5).

## Status

| Day | What | State |
| --- | --- | --- |
| 1 | Sign-up and login by email link, a private profile per user, Today page, full database schema | Done |
| 2 | Tasks page: filter by area, add, edit, priority, reminder time, notes, done list | Done |
| 3 | Calendar feeds (secret iCal link, recurring events, Teams/Zoom/Meet join links) into Today; Job applications page; Settings | Done |
| 4 | Gym page: my weekly plan (add, edit, remove), fill a week from it, edit any session, done ticks | Done |
| 5 | Email: 5am good-morning digest and 9pm evening recap (times changeable) + reminders (meetings 15 min, job steps 1 h, task reminder time). The database scheduler (pg_cron, every 5 min) calls /api/cron with a one-time token. Needs SUPABASE_SERVICE_ROLE_KEY and RESEND_API_KEY in Vercel | Built |
| Week 2 | Money (bills, income, spending, monthly totals, repeating items, revenue by source over 6 months), Goals (by area, progress, linked tasks), Learning (courses, books, skills, progress, next session). All add/edit/remove | Done |
| Habits | Your own habits (e.g. brain training in another app): which days, tick each day, streaks, pause or delete; shown on Today, in the 5am email and the 9pm recap | Done |

## Where it runs

- Supabase project `life-dashboard` in the "Personal" organisation, London region. Schema 0001 to 0025 applied; 0026 (fixed monthly bills) needs applying before main is updated.
- Vercel project `life-dashboard` (Hobby), deployed from the `main` branch.

## One-time setup (about 30 minutes)

### 1. Supabase (database and login)

1. Sign in at https://supabase.com/dashboard. The free plan allows **2 active projects**. If you already have 2, pause one you do not use (Project settings > General > Pause project), or tell Claude and the tables can go into an existing project instead.
2. New project, name `life-dashboard`, region **London (eu-west-2)**. Save the database password in your password manager.
3. SQL Editor > New query > paste all of `supabase/migrations/0001_init.sql` > Run. Then do the same with `0002_profiles.sql`.
4. Authentication > Sign In / Providers: keep "Allow new users to sign up" **on**.
5. Authentication > Emails > SMTP Settings: connect Resend (step 5 below). Supabase's built-in email sends only a few emails an hour, which is too few once other people sign up.
6. Project Settings > API: copy the **Project URL** and the **anon / publishable key**.

### 2. Vercel (puts it online)

1. https://vercel.com/new > Import the `life-dashboard` repo from GitHub.
2. Environment variables (from `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon / publishable key
3. Deploy, then copy the site address (e.g. `https://life-dashboard-xxx.vercel.app`).
4. Back in Supabase > Authentication > URL Configuration: set **Site URL** to that address and add `https://<that address>/auth/callback` to **Redirect URLs**.

### 3. Phone

Open the site on your phone, sign in, then "Add to Home Screen" (Safari: Share button; Chrome: menu).

### 4. Google Calendar (do this now, no code needed)

- Settings > Event settings > **Add invitations to my calendar** = "From everyone". Teams and Zoom invitations sent to your Gmail then appear in Google Calendar automatically, with their join links.
- Settings > (your calendar) > **Event notifications**: add 1 day and 30 minutes, so every meeting reminds you.
- Day 3 needs: Settings > (your calendar) > Integrate calendar > **Secret address in iCal format**. Treat it like a password; paste it only into the dashboard, never into chat or code.

### 5. Resend (email, needed on day 5)

Sign in at https://resend.com, verify a sending domain (a subdomain such as `mail.yourdomain.com` is fine) and create an API key. With several users a verified domain is required: without one, Resend sends only to your own account email.

## Privacy

- Every table has row level security: each user reads and writes only their own rows.
- Once other people sign up, you hold their personal data: publish a short privacy notice and decide which company runs the service (UK GDPR).
- Calendar iCal links are secrets; they are stored per user and never shown to anyone else.
- Psychology or therapy notes do not go in this tool.

## Run locally (optional)

```
cp .env.example .env.local   # fill in the values
npm install
npm run dev
```

## Data sources
- Everyday foods: USDA FoodData Central, SR Legacy (public domain), built into lib/data/usda-foods.json by scripts/build-usda-foods.py.
- Shop products and barcodes: Open Food Facts (ODbL).
