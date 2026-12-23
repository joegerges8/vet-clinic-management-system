"use client";

import { useState } from "react";

import { formatMoney } from "@/lib/format";

type Point = { label: string; visits: number; revenue: number };

const W = 600;
const H = 200;

/** A smooth line through the points that never overshoots them (monotone cubic). */
function smoothPath(pts: [number, number][]): string {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  const n = pts.length;
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const slope = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / dx[i]);
  const tangent = pts.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    return slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  });
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${pts[i][0] + h},${pts[i][1] + tangent[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - tangent[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

/** A round number at or above `max` for the top of the axis. */
function niceMax(max: number): number {
  if (max <= 0) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= max) return m * step;
  return 10 * step;
}

/** "Clinic performance": visits or money received per month, with a Visits / Revenue switch. */
export function PerformanceChart({ data }: { data: Point[] }) {
  const [metric, setMetric] = useState<"visits" | "revenue">("visits");
  const [hover, setHover] = useState<number | null>(null);

  const values = data.map((d) => d[metric]);
  const top = niceMax(Math.max(...values, 0));
  const x = (i: number) => (data.length === 1 ? W / 2 : (i / (data.length - 1)) * W);
  const y = (v: number) => H - (v / top) * H;
  const pts = values.map((v, i) => [x(i), y(v)] as [number, number]);
  const line = smoothPath(pts);
  const fmt = (v: number) => (metric === "revenue" ? formatMoney(v).replace(/\.00$/, "") : String(v));

  return (
    <div>
      <div className="mb-3 flex w-fit overflow-hidden rounded-lg border border-border sm:absolute sm:top-5 sm:right-5 sm:mb-0" role="radiogroup" aria-label="Show">
        {(["visits", "revenue"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={metric === m}
            onClick={() => setMetric(m)}
            className={
              "px-3 py-1.5 text-[0.6875rem] font-medium capitalize transition-colors " +
              (metric === m ? "bg-primary text-white" : "text-muted-foreground hover:bg-muted")
            }
          >
            {m}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        {/* y axis */}
        <div className="relative h-[200px] w-12 shrink-0 text-right text-[0.6875rem] text-muted-foreground tabular-nums">
          {[1, 0.75, 0.5, 0.25, 0].map((f) => (
            <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
              {fmt(Math.round(top * f))}
            </span>
          ))}
        </div>

        <div className="relative h-[200px] flex-1" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <defs>
              <linearGradient id="perf-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0c7a8b" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#0c7a8b" stopOpacity={0} />
              </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
              <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="rgba(0,0,0,0.05)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={`${line} L${W},${H} L0,${H} Z`} fill="url(#perf-fill)" />
            <path d={line} fill="none" stroke="#0c7a8b" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </svg>

          {/* hover areas, one per month */}
          {data.map((d, i) => (
            <div
              key={d.label}
              className="absolute inset-y-0"
              style={{ left: `${(x(i) / W) * 100}%`, width: `${100 / data.length}%`, transform: "translateX(-50%)" }}
              onMouseEnter={() => setHover(i)}
            />
          ))}
          {hover != null && (
            <>
              <div
                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#0c7a8b] shadow"
                style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(values[hover]) / H) * 100}%` }}
              />
              <div
                className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm"
                style={{ left: `${(x(hover) / W) * 100}%`, top: `calc(${(y(values[hover]) / H) * 100}% - 52px)` }}
              >
                <p className="font-medium">{data[hover].label}</p>
                <p className="text-muted-foreground">
                  {metric === "revenue" ? "Received" : "Visits"}: <span className="text-foreground tabular-nums">{fmt(values[hover])}</span>
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* x axis */}
      <div className="relative mt-2 ml-14 h-4 text-[0.6875rem] text-muted-foreground">
        {data.map((d, i) => (
          <span key={d.label} className="absolute -translate-x-1/2" style={{ left: `${(x(i) / W) * 100}%` }}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Ring chart with a legend in percent. */
export function Donut({ slices }: { slices: { name: string; value: number; color: string }[] }) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const r = 55;
  const circumference = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0;
  let offset = 0;

  return (
    <div>
      <svg viewBox="0 0 140 140" className="mx-auto h-[140px]" role="img" aria-label="Share by type">
        <circle cx={70} cy={70} r={r} fill="none" stroke="var(--muted)" strokeWidth={22} />
        {total > 0 &&
          slices.map((s) => {
            const len = (s.value / total) * circumference;
            const el = (
              <circle
                key={s.name}
                cx={70}
                cy={70}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={22}
                strokeDasharray={`${Math.max(len - gap, 0.5)} ${circumference}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              />
            );
            offset += len;
            return el;
          })}
      </svg>
      <ul className="mt-2 space-y-1.5">
        {slices.map((s) => (
          <li key={s.name} className="flex items-center gap-2 text-[0.6875rem]">
            <span className="size-2 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="truncate text-card-foreground">{s.name}</span>
            <span className="ml-auto font-mono text-muted-foreground">{total ? Math.round((s.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Columns per period, with the series stacked (e.g. new + returning customers), and a tooltip on hover.
 * `series` names and colours the parts of each column, bottom first.
 */
export function StackedBars({
  data,
  series,
  height = 200,
}: {
  data: { label: string; tooltip?: string; values: number[] }[];
  series: { name: string; color: string }[];
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const top = niceMax(Math.max(...data.map((d) => d.values.reduce((a, b) => a + b, 0)), 0));

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex gap-4 text-[0.6875rem] text-muted-foreground">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <div className="relative w-10 shrink-0 text-right text-[0.6875rem] text-muted-foreground tabular-nums" style={{ height }}>
          {[1, 0.5, 0].map((f) => (
            <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
              {Math.round(top * f).toLocaleString("en-US")}
            </span>
          ))}
        </div>
        <div className="relative flex-1" style={{ height }} onMouseLeave={() => setHover(null)}>
          {[0, 0.5, 1].map((f) => (
            <div key={f} className="absolute inset-x-0 border-t border-dashed border-black/5" style={{ top: `${f * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[6%] px-[2%]">
            {data.map((d, i) => {
              const total = d.values.reduce((a, b) => a + b, 0);
              return (
                <div
                  key={d.label}
                  className="relative flex h-full flex-1 flex-col justify-end"
                  onMouseEnter={() => setHover(i)}
                >
                  <div
                    className={`flex flex-col-reverse overflow-hidden rounded-t-md transition-opacity ${hover != null && hover !== i ? "opacity-60" : ""}`}
                    style={{ height: `${(total / top) * 100}%` }}
                  >
                    {d.values.map((v, k) => (
                      <div key={k} style={{ height: total ? `${(v / total) * 100}%` : 0, background: series[k].color }} />
                    ))}
                  </div>
                  {hover === i && (
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs whitespace-nowrap shadow-sm">
                      <p className="font-medium">{d.tooltip ?? d.label}</p>
                      {d.values.map((v, k) => (
                        <p key={k} className="text-muted-foreground">
                          {series[k].name}: <span className="text-foreground tabular-nums">{v.toLocaleString("en-US")}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mt-2 ml-12 flex gap-[6%] px-[2%] text-[0.6875rem] text-muted-foreground">
        {data.map((d, i) => (
          // With many columns, every other label is left out on phones so they do not overlap.
          <span key={d.label} className={`flex-1 text-center ${data.length > 8 && i % 2 ? "max-sm:invisible" : ""}`}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}
