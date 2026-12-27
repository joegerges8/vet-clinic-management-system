import {
  Banknote,
  CalendarDays,
  ChartColumn,
  Hourglass,
  PawPrint,
  Plus,
  Receipt,
  Stethoscope,
  Tags,
  TriangleAlert,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";

import { getStaff } from "@/lib/auth";
import { loadDashboard, type Dashboard } from "@/lib/dashboard";
import { formatMoney, formatTime } from "@/lib/format";
import { todayInBeirut } from "@/lib/pet";
import { createClient } from "@/lib/supabase/server";
import { ITEM_TYPE_LABEL } from "@/lib/vet";
import { visitReason, type VisitStatus } from "@/lib/visit";

import { Donut, PerformanceChart } from "./charts";
import { Card, PageHeader, StatCard } from "./ui";

export const metadata: Metadata = { title: "Dashboard" };

/** Status badges in the dashboard's colours. */
const STATUS: Record<VisitStatus, { bg: string; color: string; label: string }> = {
  waiting: { bg: "#fef3c7", color: "#92400e", label: "Waiting" },
  in_consultation: { bg: "#dbeafe", color: "#1e40af", label: "With the vet" },
  hospitalized: { bg: "#ffe4e6", color: "#9f1239", label: "Hospitalized" },
  ready_for_payment: { bg: "#ede9fe", color: "#5b21b6", label: "Ready to pay" },
  closed: { bg: "#d1fae5", color: "#065f46", label: "Done" },
  cancelled: { bg: "#f1f5f9", color: "#475569", label: "Cancelled" },
};

const TYPE_COLOR = { service: "#0c7a8b", vaccine: "#10b981", medication: "#6366f1", product: "#f59e0b", other: "#94a3b8" };

const longDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Beirut",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const beirutHour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", hourCycle: "h23" });

function greeting(now: Date): string {
  const hour = Number(beirutHour.format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** Percent change, or null when there is nothing to compare with. */
function change(now: number, before: number): number | null {
  return before > 0 ? ((now - before) / before) * 100 : null;
}

/** Admin home: today at a glance, this month's figures, and shortcuts. */
export default async function AdminDashboard() {
  await io(); // today's date is read below: keep it out of the prerender
  const supabase = await createClient();
  const now = new Date();
  const [staff, { data: clinic }] = await Promise.all([
    getStaff(),
    supabase.from("clinic_settings").select("name").maybeSingle(),
  ]);
  const firstName = staff?.fullName.replace(/@.*/, "").split(" ")[0] ?? "";

  let data: Dashboard;
  try {
    data = await loadDashboard(supabase, todayInBeirut());
  } catch (e) {
    console.error("loadDashboard failed", e);
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={`${greeting(now)}${firstName ? `, ${firstName}` : ""}`} />
        <p className="text-sm text-destructive">The dashboard could not be loaded. Refresh the page to try again.</p>
      </div>
    );
  }

  const { today, patients, revenue, unpaid } = data;
  const slices = data.billedByType.map((t) => ({
    name: t.type === "other" ? "Other items" : ITEM_TYPE_LABEL[t.type],
    value: t.amount,
    color: TYPE_COLOR[t.type],
  }));

  const alerts: { icon: LucideIcon; color: string; text: string; href: string }[] = [];
  if (today.waiting) alerts.push({ icon: Hourglass, color: "#f59e0b", text: `${today.waiting} waiting to see a vet`, href: "/reception" });
  if (today.readyToPay)
    alerts.push({ icon: Receipt, color: "#6366f1", text: `${today.readyToPay} ready to pay at reception`, href: "/reception" });
  if (today.appointmentsLeft)
    alerts.push({
      icon: CalendarDays,
      color: "#0c7a8b",
      text: `${today.appointmentsLeft} more appointment${today.appointmentsLeft === 1 ? "" : "s"} today`,
      href: "/reception/calendar",
    });
  if (unpaid.visits)
    alerts.push({
      icon: TriangleAlert,
      color: "#ef4444",
      text: `${unpaid.visits} visit${unpaid.visits === 1 ? "" : "s"} still owe ${formatMoney(unpaid.total)}`,
      href: "/admin/reports",
    });

  return (
    <div className="flex min-h-0 flex-col gap-6">
      <PageHeader
        title={`${greeting(now)}${firstName ? `, ${firstName}` : ""}`}
        subtitle={`${longDate.format(now)} · ${clinic?.name || "Vet Clinic"}`}
      >
        <Link
          href="/reception/calendar"
          className="flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-[0.8125rem] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus size={14} />
          New appointment
        </Link>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Visits today"
          value={String(today.active)}
          note={`${today.closed} done · ${today.open} in progress`}
          icon={Stethoscope}
          color="#0c7a8b"
        />
        <StatCard
          label="Patients"
          value={patients.total.toLocaleString("en-US")}
          note={`${patients.seenThisMonth} seen this month`}
          icon={PawPrint}
          color="#10b981"
        />
        <StatCard
          label="Received this month"
          value={formatMoney(revenue.thisMonth)}
          note={`vs ${formatMoney(revenue.lastMonth)} last month`}
          icon={Banknote}
          color="#6366f1"
          trend={change(revenue.thisMonth, revenue.lastMonth)}
        />
        <StatCard
          label="Unpaid balances"
          value={formatMoney(unpaid.total)}
          note={`${unpaid.visits} visit${unpaid.visits === 1 ? "" : "s"}, any day`}
          icon={Wallet}
          color="#f59e0b"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Clinic performance"
          subtitle={`${data.chart[0].label} – ${data.chart.at(-1)!.label} ${data.chart.at(-1)!.month.slice(0, 4)}`}
          className="relative lg:col-span-2"
        >
          <PerformanceChart data={data.chart} />
        </Card>
        <Card title="Billed by type" subtitle="This month">
          {slices.length ? (
            <Donut slices={slices} />
          ) : (
            <p className="py-10 text-center text-xs text-muted-foreground">Nothing billed this month yet.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="Today's visits"
          className="lg:col-span-2"
          action={
            <Link href="/admin/reports" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          }
        >
          {today.visits.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">No visits yet today.</p>
          ) : (
            <div className="space-y-1">
              {today.visits.map((v) => {
                const s = STATUS[v.status];
                return (
                  <Link
                    key={v.id}
                    href={`/reception/visits/${v.id}/checkout`}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50"
                  >
                    <span className="w-[2.75rem] shrink-0 font-mono text-xs text-muted-foreground">{formatTime(v.arrived_at)}</span>
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <PawPrint size={13} className="text-primary" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.8125rem] font-medium text-card-foreground">
                        {v.pet?.name} <span className="font-normal text-muted-foreground capitalize">· {v.pet?.species}</span>
                      </span>
                      <span className="block truncate text-[0.6875rem] text-muted-foreground">
                        {v.owner?.first_name} {v.owner?.last_name} · {visitReason(v.reason)}
                      </span>
                    </span>
                    <span className="hidden text-[0.6875rem] text-muted-foreground xl:block">
                      {v.doctor?.name ? `Dr ${v.doctor.name}` : ""}
                    </span>
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold"
                      style={{ background: s.bg, color: s.color }}
                    >
                      {s.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card title="Needs attention" className="flex-1">
            {alerts.length === 0 ? (
              <p className="text-xs text-muted-foreground">Nothing needs attention right now.</p>
            ) : (
              <ul className="-mt-1 space-y-3">
                {alerts.map((a) => (
                  <li key={a.text}>
                    <Link href={a.href} className="flex items-start gap-2.5 hover:underline">
                      <a.icon size={14} className="mt-0.5 shrink-0" style={{ color: a.color }} />
                      <span className="text-xs leading-[1.4] text-card-foreground">{a.text}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Quick actions">
            <div className="-mt-1 grid grid-cols-2 gap-2">
              {[
                { label: "Add customer", icon: UserPlus, href: "/customers/new" },
                { label: "Calendar", icon: CalendarDays, href: "/reception/calendar" },
                { label: "Price list", icon: Tags, href: "/admin/catalog" },
                { label: "Reports", icon: ChartColumn, href: "/admin/reports" },
              ].map(({ label, icon: Icon, href }) => (
                <Link
                  key={label}
                  href={href}
                  className="flex flex-col items-center gap-1.5 rounded-lg border border-border p-3 transition-colors hover:border-primary/30 hover:bg-accent/40"
                >
                  <Icon size={15} className="text-primary" />
                  <span className="text-[0.6875rem] font-medium text-card-foreground">{label}</span>
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
