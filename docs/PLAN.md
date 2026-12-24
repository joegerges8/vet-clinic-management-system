# Vet Clinic Management System: Project Plan

Built in-house (Option A): Next.js + Supabase.

## 1. Workflow

```
Customer arrives
   ↓
RECEPTION: search owner → found? open profile : create new profile
   ↓ register pet, write reason for visit                  → visit status: waiting
VET: opens visit from the waiting list, sees full history  → in_consultation
   ↓ examines, vaccinates, treats, prescribes, notes,
   ↓ adds billable items                                   → ready_for_payment
RECEPTION: items and prices pre-filled → adjust, take payment, print summary
   ↓ book next appointment                                 → closed
SYSTEM: WhatsApp confirmation, then reminders before the appointment / vaccine due date
```

The visit status is the backbone: it is how the vet sees who is waiting and how reception sees who is ready to pay.

## 2. Stack

| Layer | Choice |
|---|---|
| App | Next.js (App Router, TypeScript) |
| UI | Tailwind + shadcn/ui |
| Database, auth, storage | Supabase (Postgres, Row Level Security, roles) |
| Scheduler | Supabase pg_cron + Edge Function |
| WhatsApp | Meta Cloud API (Interakt if a faster start is needed) |
| Printing | Print-styled receipt page (`@media print`), optional PDF with `@react-pdf/renderer` |
| Forms and validation | React Hook Form + Zod |
| Calendar | FullCalendar or a custom day/week grid |
| App hosting | Vercel (runs the Next.js app: screens + server code) |

**Hosting split (decided):** Supabase hosts the database, login, file storage and the WhatsApp reminder sender (pg_cron + Edge Function). Vercel hosts the Next.js app. The app connects to Supabase with the project URL and publishable key set as Vercel environment variables.

```
Staff browser → Vercel (Next.js app) → Supabase (PostgreSQL, auth, storage, reminders) → WhatsApp API
```

## 3. Database

Implemented in [`supabase/migrations/20261219000000_initial_schema.sql`](../supabase/migrations/20261219000000_initial_schema.sql).

| Table | Purpose |
|---|---|
| `profiles` | Staff accounts and roles (reception / vet / admin) |
| `owners` | Customers: name, phone (+961 format), address, notes, WhatsApp consent |
| `pets` | Animals; one owner has many pets. Medical history belongs to the pet |
| `visits` | One row per clinic visit; status drives the workflow |
| `consultations` | Vet's record: weight, temperature, diagnosis, treatment, notes, follow-up days |
| `vaccinations` | Vaccines given, batch number, next due date (auto-computed) |
| `prescriptions` | Medication, dose, frequency, duration, instructions |
| `catalog_items` | Services, vaccines, medications, products with prices |
| `invoice_items` | Billable lines on a visit (added by vet or reception) |
| `payments` | Payments taken at reception |
| `appointments` | Next appointments; double-booking a vet is blocked by the database |
| `reminders` | WhatsApp queue, filled automatically by triggers |
| `audit_log` | Every insert/update/delete with old and new values |

What the database already does by itself:

- **New vs. returning customer** is derived (`owner_overview.is_returning`), never stored.
- **Search**: `search_owners('...')` finds by name, last name, phone digits or pet name.
- **Totals**: `visit_balance` view gives total, paid and balance per visit.
- **Status timestamps**: arrival, consultation start, ready, closed are stamped automatically.
- **Closed visits are locked**: medical and billing records cannot change after closing (admin excepted), and every change is in the audit log.
- **Vaccines**: the vet picks "remind the client after" from the clinic's schedule (`vaccine_schedules`: e.g. PCH → PCHR in 1 month, deworming 15 days / 1 / 3 months), which sets the next due date and the vaccine the reminder names; items without a schedule fall back to the catalog's `vaccine_valid_days`.
- **Reminders**: booking an appointment queues a confirmation (no 24-hour reminder: the clinic chose not to send one); a vaccination queues a reminder 3 days before the due date at 10:00 Beirut time. Rescheduling or cancelling updates the queue. Every customer gets reminders (`whatsapp_opt_in` defaults to true; set it to false for a customer who asks to stop).
- **Access**: RLS policies per role. Reception cannot write medical records; vets cannot take payments; only admins delete. Vets can also create and edit customers and pets and open visits (shared `/customers` pages).

All times are stored in UTC (`timestamptz`) and displayed in Beirut time.

## 4. Features by role

**Reception**
- Instant search by name, last name, phone or pet name
- Create owner and pet profiles
- Open a visit with the reason; live waiting list
- Checkout: items, discount, payment, printable summary
- Calendar: book, reschedule, cancel; check in arrivals (appointment → visit)

**Vet**
- Today's waiting list
- Pet timeline: past visits, vaccines, medications, weight history, allergies
- Visit form: diagnosis, treatment, vaccines, prescriptions, notes, follow-up
- Billable items that flow to reception

**Admin**
- Price, product and stock catalog
- Daily revenue report
- Staff accounts and roles, audit log

**Automation**
- WhatsApp: booking confirmation, vaccine-due reminder (3 days before)
- Customer replies (confirm / reschedule) update the appointment (phase 7)

## 5. Roadmap (solo, part-time)

| Phase | Work | Time | Status |
|---|---|---|---|
| 0 | Meta Business verification and clinic WhatsApp number (runs in parallel) | 1 hour, then wait | ☐ |
| 1 | Supabase project, schema, auth, roles, RLS | 3–4 days | schema written ✅ |
| 2 | Reception: search, owner/pet creation, open visit, waiting list | 1 week | ☐ |
| 3 | Vet: waiting list, pet history, visit form, vaccines, prescriptions | 1–2 weeks | ☐ |
| 4 | Billing: catalog, invoice, payment, printable receipt | 1 week | ☐ |
| 5 | Appointments: calendar, booking at checkout, check-in | 4–5 days | ☐ |
| 6 | WhatsApp: templates, scheduler (pg_cron), sender Edge Function | 4–5 days | ☐ |
| 7 | Reply webhook, retries, delivery status | 2–3 days | ☐ |
| 8 | Testing with clinic staff, fixes, backups, deployment | 1–2 weeks | ☐ |

Full version: about 7–10 weeks part-time. The MVP (phases 1–5) is usable in about 4–6 weeks; WhatsApp can be added after launch.

## 6. Suggested app structure

```
web/                      Next.js app
 app/
  (auth)/login/
  reception/
    page.tsx              search + waiting list
    owners/[id]/          owner profile, pets, history
    visits/[id]/checkout/ items, payment, book next appointment
    calendar/
  vet/
    page.tsx              today's waiting list
    visits/[id]/          pet timeline + visit form
  admin/
    catalog/  staff/  reports/  audit/
  print/visits/[id]/      receipt / visit summary (print CSS)
lib/supabase/             browser + server clients, generated types
supabase/
  migrations/             SQL schema
  functions/send-reminders/  Edge Function (phase 6)
  seed.sql
```

Route access by role is enforced in Next.js middleware (UX) and by RLS in the database (security).

## 7. Costs

| Item | Cost |
|---|---|
| Domain | ~$12/year |
| Supabase Pro | ~$25/month |
| Vercel Pro (app hosting; free Hobby plan while building) | ~$20/month |
| WhatsApp messages | per message, a few dollars/month at clinic volume (check Meta's current Lebanon rates) |
| Thermal receipt printer | $60–150 one-time |
| Development | your time |
| **Running cost** | **~$45–50/month** |

Use a paid Supabase tier in production: this is real medical and client data and needs daily backups.

## 8. Decisions to make before coding the UI

- [ ] Internet reliability at the clinic: cloud only, PWA with offline support, or local server + cloud backup
- [x] Interface language: **English only**
- [x] Currency: **USD only**
- [x] WhatsApp route: **Meta Cloud API directly**
- [x] Animals: **cats and dogs only** (enforced by the database)
- [x] Vets: **4** (calendar per vet, vet assigned to appointments and visits)
- [x] Existing data: **SQL database to import** before go-live (plan in `project plan/10-decisions-and-risks.md`)

## 9. Risks

- **Privacy**: RLS per role, strong passwords, HTTPS only, no shared logins
- **Data loss**: automatic daily backups plus a tested restore
- **WhatsApp template rejection**: plain, Utility-category templates, submitted early
- **Staff adoption**: reception search must be one click and fast, or staff go back to paper
- **Scope creep**: finish the MVP before stock, reports and extras
