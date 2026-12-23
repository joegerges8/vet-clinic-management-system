import { PhoneOff, UserCheck, UserMinus, UserPlus, Users } from "lucide-react";
import Link from "next/link";

import { Donut, StackedBars } from "@/app/(staff)/admin/charts";
import { Card, StatCard } from "@/app/(staff)/admin/ui";
import { formatDate, formatPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/** What the database function customer_report() returns (see the customer_report migration). */
type CustomerRow = { id: string; name: string; phone: string; visits: number; pets: number; last_visit: string };
type Report = {
  totals: {
    customers: number;
    active_12m: number;
    new_this_month: number;
    lapsed: number;
    never_visited: number;
    whatsapp_on: number;
    missing_phone: number;
    avg_visits_12m: number | null;
  };
  monthly: { month: string; active: number; new: number }[];
  yearly: { year: number; customers: number; visits: number }[];
  species: { dog: number; cat: number };
  pets_per_customer: Record<"0" | "1" | "2" | "3" | "4+", number>;
  frequency_12m: Record<"1" | "2-3" | "4-5" | "6+", number>;
  top_12m: CustomerRow[];
  to_call_back: CustomerRow[];
  to_call_back_count: number;
};

const monthShort = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const asMonth = (m: string) => new Date(`${m}-01T00:00:00Z`);
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
const n = (v: number) => v.toLocaleString("en-US");

/** Admin only: figures and charts about the clinic's customers, below the search on the Customers page. */
export async function CustomerReports() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("customer_report");
  if (error || !data) {
    if (error) console.error("customer_report failed", error);
    return <p className="text-sm text-destructive">The customer reports could not be loaded. Refresh the page to try again.</p>;
  }
  const r = data as unknown as Report;
  const t = r.totals;
  const lastFull = r.monthly.at(-2);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-lg font-medium tracking-[-0.01em]">Customer reports</h2>
        <p className="text-xs text-muted-foreground">
          From every visit since the old system, cancelled visits left out. Only admins see this part.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Customers"
          value={n(t.customers)}
          note={`${n(t.whatsapp_on)} get WhatsApp messages`}
          icon={Users}
          color="#0c7a8b"
        />
        <StatCard
          label="Active (last 12 months)"
          value={n(t.active_12m)}
          note={`${pct(t.active_12m, t.customers)}% of all · ${t.avg_visits_12m ?? 0} visits each on average`}
          icon={UserCheck}
          color="#10b981"
        />
        <StatCard
          label="New this month"
          value={n(t.new_this_month)}
          note={lastFull ? `First visit this month · ${lastFull.new} in ${monthShort.format(asMonth(lastFull.month))}` : "First visit this month"}
          icon={UserPlus}
          color="#6366f1"
        />
        <StatCard
          label="Not seen for 12+ months"
          value={n(t.lapsed)}
          note={`${n(r.to_call_back_count)} of them last came 1–2 years ago`}
          icon={UserMinus}
          color="#f59e0b"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Customers per month" subtitle="Customers who came in, new and returning · last 12 months" className="lg:col-span-2">
          <StackedBars
            series={[
              { name: "Returning", color: "#0c7a8b" },
              { name: "New (first visit)", color: "#6ee7b7" },
            ]}
            data={r.monthly.map((m) => ({
              label: monthShort.format(asMonth(m.month)),
              tooltip: monthLong.format(asMonth(m.month)),
              values: [Math.max(m.active - m.new, 0), m.new],
            }))}
          />
        </Card>
        <Card title="Pets" subtitle="Living pets on file">
          <Donut
            slices={[
              { name: `Dogs · ${n(r.species.dog)}`, value: r.species.dog, color: "#0c7a8b" },
              { name: `Cats · ${n(r.species.cat)}`, value: r.species.cat, color: "#f59e0b" },
            ]}
          />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Customers per year" subtitle={`${r.yearly[0]?.year ?? ""} – ${r.yearly.at(-1)?.year ?? ""}`} className="lg:col-span-2">
          <StackedBars
            series={[{ name: "Customers", color: "#0c7a8b" }]}
            data={r.yearly.map((y) => ({
              label: String(y.year),
              tooltip: `${y.year} · ${n(y.visits)} visits`,
              values: [y.customers],
            }))}
          />
        </Card>
        <div className="flex flex-col gap-4">
          <Card title="Visits per customer" subtitle="Active customers, last 12 months">
            <Bars
              rows={[
                { label: "1 visit", value: r.frequency_12m["1"] },
                { label: "2–3 visits", value: r.frequency_12m["2-3"] },
                { label: "4–5 visits", value: r.frequency_12m["4-5"] },
                { label: "6 or more", value: r.frequency_12m["6+"] },
              ]}
            />
          </Card>
          <Card title="Pets per customer">
            <Bars
              rows={[
                { label: "1 pet", value: r.pets_per_customer["1"] },
                { label: "2 pets", value: r.pets_per_customer["2"] },
                { label: "3 pets", value: r.pets_per_customer["3"] },
                { label: "4 or more", value: r.pets_per_customer["4+"] },
              ]}
            />
          </Card>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Most frequent customers" subtitle="Most visits in the last 12 months">
          <CustomerTable rows={r.top_12m} visitsLabel="Visits" empty="No visits in the last 12 months." />
        </Card>
        <Card
          title="Customers to call back"
          subtitle={`Regulars whose last visit was 1–2 years ago · top 10 of ${n(r.to_call_back_count)}`}
        >
          <CustomerTable rows={r.to_call_back} visitsLabel="Visits ever" empty="Nobody to call back." />
        </Card>
      </div>

      {(t.missing_phone > 0 || t.never_visited > 0) && (
        <Card title="Records to complete">
          <ul className="-mt-1 space-y-2 text-xs">
            {t.missing_phone > 0 && (
              <li className="flex items-center gap-2">
                <PhoneOff size={14} className="text-red-500" />
                {n(t.missing_phone)} customers have no phone number (from the old system). Reception is asked for one the next time
                the customer is edited.
              </li>
            )}
            {t.never_visited > 0 && (
              <li className="flex items-center gap-2">
                <UserMinus size={14} className="text-amber-500" />
                {n(t.never_visited)} customers have never had a visit.
              </li>
            )}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** Horizontal bars with the count and share of the total. */
function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  return (
    <ul className="-mt-1 space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-[0.6875rem]">
          <div className="mb-1 flex justify-between">
            <span className="text-card-foreground">{r.label}</span>
            <span className="font-mono text-muted-foreground">
              {n(r.value)} · {pct(r.value, total)}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function CustomerTable({ rows, visitsLabel, empty }: { rows: CustomerRow[]; visitsLabel: string; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-xs text-muted-foreground">{empty}</p>;
  return (
    <div className="-mx-5 -mb-5 overflow-x-auto">
    <table className="w-full min-w-[26rem] text-[0.8125rem]">
      <thead className="border-y border-border bg-muted/50 text-left text-[0.6875rem] tracking-wide text-muted-foreground uppercase">
        <tr>
          <th className="px-5 py-2 font-medium">Customer</th>
          <th className="px-3 py-2 text-right font-medium">Pets</th>
          <th className="px-3 py-2 text-right font-medium">{visitsLabel}</th>
          <th className="px-5 py-2 text-right font-medium">Last visit</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((c) => (
          <tr key={c.id} className="hover:bg-muted/40">
            <td className="px-5 py-2">
              <Link href={`/customers/${c.id}`} className="font-medium hover:underline">
                {c.name}
              </Link>
              <div className="text-[0.6875rem] text-muted-foreground tabular-nums">
                {c.phone === "0" ? "No phone" : formatPhone(c.phone)}
              </div>
            </td>
            <td className="px-3 py-2 text-right tabular-nums">{c.pets}</td>
            <td className="px-3 py-2 text-right font-medium tabular-nums">{c.visits}</td>
            <td className="px-5 py-2 text-right whitespace-nowrap text-muted-foreground">{formatDate(c.last_visit)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
