# Vet Clinic Management System

Reception and vet workflow for a veterinary clinic: customer and pet profiles, visits, medical records, vaccines, prescriptions, billing, appointments and WhatsApp reminders.

See [docs/PLAN.md](docs/PLAN.md) for the full plan.

## Getting started

### 1. Database (Supabase)

1. Create a project at [supabase.com](https://supabase.com) and install the [Supabase CLI](https://supabase.com/docs/guides/cli).
2. Link and push the schema:
   ```bash
   supabase login
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```
   Or paste each file in `supabase/migrations/` into the SQL editor and run them in filename order.

   **Every new table needs two things in its migration:** `enable row level security` with policies, *and* `grant` statements to `authenticated` (see `20261220000000_api_grants.sql`). This project does not grant table access to the API automatically, so a table without grants gives "permission denied" in the app.
3. Optional: run `supabase/seed.sql` to load a sample price catalog.
4. Create your first user in **Authentication → Users**, then make them admin in the SQL editor:
   ```sql
   update profiles set role = 'admin', full_name = 'Your Name'
   where id = (select id from auth.users where email = 'you@example.com');
   ```
   New users have no role, and therefore no access, until an admin assigns one.

### 2. App (Next.js 16, in `web/`)

```bash
cd web
npm install
```

Copy `web/.env.example` to `web/.env.local` and fill in the values (never commit `.env.local`):

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key, sb_publishable_...>
```

Generate TypeScript types from the database (from inside `web/`):

```bash
supabase gen types typescript --linked > lib/supabase/database.types.ts
```

Run it:

```bash
npm run dev      # http://localhost:3000
npm run build    # production build check
npm run lint
```

How the app is organised:

| Path | What |
|---|---|
| `proxy.ts` | Runs before every request: refreshes the login session, sends logged-out visitors to `/login` |
| `lib/auth.ts` | `getStaff()` and `requireRole()`: who is logged in, and which sections they may open |
| `lib/supabase/` | Supabase clients for the browser, the server and the proxy |
| `app/login`, `app/pending` | Sign-in page; "waiting for an administrator" page for accounts without a role |
| `app/reception`, `app/vet`, `app/admin` | One section per role; each layout checks the role (admins may open all) |
| `app/print` | Receipts and visit summaries (80 mm and A4), without the top bar; reception, vets and admins |
| `components/staff-shell.tsx` | Top bar with the menu for the user's role and sign out |

Cache Components is on (`next.config.ts`): anything that reads the login cookie must render inside `<Suspense>`, as the section layouts do.

### 3. Deploy the app (Vercel)

1. Push the repo to GitHub.
2. In [vercel.com](https://vercel.com): **Add New → Project**, import this repo.
3. Set **Root Directory** to `web`. Vercel detects Next.js; keep the default build settings.
4. In **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then deploy.
5. Optional: in **Settings → Domains**, attach the clinic's own domain.
6. In Supabase → **Authentication → URL Configuration**, set the Site URL to the Vercel address so login redirects work.

The free Hobby plan is fine for development; switch to **Vercel Pro** before the clinic uses the app (Hobby is non-commercial only).

The Supabase `service_role` key is only for the reminder Edge Function inside Supabase; never put it in Vercel or the browser.
