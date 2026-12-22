import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Page title in the admin design: title, small grey line under it, actions on the right. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl leading-normal font-medium tracking-[-0.02em] text-foreground">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{subtitle}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

/** White card with a title. */
export function Card({
  title,
  subtitle,
  action,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`rounded-xl border border-border bg-card p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg leading-normal font-medium tracking-[-0.01em] text-card-foreground">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Figure tile: tinted icon, optional trend, big number, label and a note. */
export function StatCard({
  label,
  value,
  note,
  icon: Icon,
  color,
  trend,
}: {
  label: string;
  value: string;
  note?: string;
  icon: LucideIcon;
  /** Accent colour of the icon, as a hex code. */
  color: string;
  /** Change in percent against the period before; left out when there is nothing to compare. */
  trend?: number | null;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
      <div className="flex items-start justify-between">
        <div className="rounded-lg p-2" style={{ background: `${color}15` }}>
          <Icon size={16} style={{ color }} />
        </div>
        {trend != null && Number.isFinite(trend) && (
          <span
            className={`flex items-center gap-0.5 text-[0.6875rem] font-medium ${trend >= 0 ? "text-emerald-600" : "text-red-600"}`}
          >
            {trend >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {trend >= 0 ? "+" : ""}
            {trend.toFixed(1).replace(/\.0$/, "")}%
          </span>
        )}
      </div>
      <div>
        <p className="text-[1.375rem] leading-[1.1] font-bold tracking-[-0.02em] text-card-foreground tabular-nums">{value}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
      </div>
      {note && <p className="text-[0.6875rem] text-muted-foreground">{note}</p>}
    </div>
  );
}
