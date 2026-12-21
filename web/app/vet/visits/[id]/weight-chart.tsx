"use client";

import { ScaleIcon } from "lucide-react";
import { useRef, useState } from "react";

import { formatDate } from "@/lib/format";

export type WeightPoint = { date: string; kg: number };

const W = 400;
const H = 150;
const PAD = { top: 12, right: 48, bottom: 22, left: 34 };
const LINE = "#0f766e"; // teal-700, the app's accent
const GRID = "#e4e4e7"; // zinc-200
const AXIS_TEXT = "#71717a"; // zinc-500

/** Clean tick step for a range (0.1, 0.2, 0.5, 1, 2, 5, ...) giving about 3–4 ticks. */
function niceStep(range: number): number {
  const raw = range / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

/** Weight over the pet's visits (oldest to newest), with a hover readout and a table view. */
export function WeightChart({ points }: { points: WeightPoint[] }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const header = (
    <h2 className="flex items-center gap-2 font-semibold">
      <ScaleIcon className="size-4 text-muted-foreground" /> Weight (kg)
    </h2>
  );

  if (points.length === 0) {
    return (
      <section className="space-y-1 rounded-xl border bg-white p-4">
        {header}
        <p className="text-sm text-muted-foreground">No weight recorded yet.</p>
      </section>
    );
  }
  if (points.length === 1) {
    return (
      <section className="space-y-1 rounded-xl border bg-white p-4">
        {header}
        <p className="text-sm">
          <span className="text-lg font-semibold tabular-nums">{points[0].kg} kg</span>{" "}
          <span className="text-muted-foreground">on {formatDate(points[0].date)}</span>
        </p>
      </section>
    );
  }

  const times = points.map((p) => new Date(p.date + "T00:00:00Z").getTime());
  const t0 = times[0];
  const t1 = times[times.length - 1] === t0 ? t0 + 86_400_000 : times[times.length - 1];
  const kgs = points.map((p) => p.kg);
  let lo = Math.min(...kgs);
  let hi = Math.max(...kgs);
  if (hi - lo < 0.2) {
    lo -= 0.5;
    hi += 0.5;
  }
  const step = niceStep(hi - lo);
  const yMin = Math.max(0, Math.floor(lo / step) * step);
  const yMax = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + step / 2; v += step) ticks.push(Number(v.toFixed(2)));

  const x = (t: number) => PAD.left + ((t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right);
  const y = (kg: number) => PAD.top + (1 - (kg - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const xs = times.map(x);
  const path = points.map((p, i) => `${i ? "L" : "M"}${xs[i].toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");
  const last = points.length - 1;

  /** Snap the crosshair to the weighing nearest the pointer. */
  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - px) < Math.abs(xs[best] - px)) best = i;
    setHover(best);
  }

  const h = hover !== null ? points[hover] : null;
  const change = points[last].kg - points[last - 1].kg;

  return (
    <section className="space-y-2 rounded-xl border bg-white p-4">
      <div className="flex items-baseline justify-between gap-2">
        {header}
        <span className="text-xs text-muted-foreground">
          {change === 0 ? "No change" : `${change > 0 ? "+" : "−"}${Math.abs(change).toFixed(2).replace(/\.?0+$/, "")} kg`} since{" "}
          {formatDate(points[last - 1].date)}
        </span>
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none select-none"
          role="img"
          aria-label={`Weight from ${points[0].kg} kg on ${formatDate(points[0].date)} to ${points[last].kg} kg on ${formatDate(points[last].date)}`}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill={AXIS_TEXT}>
                {t}
              </text>
            </g>
          ))}
          <text x={xs[0]} y={H - 6} fontSize={10} fill={AXIS_TEXT}>
            {formatDate(points[0].date)}
          </text>
          <text x={xs[last]} y={H - 6} fontSize={10} fill={AXIS_TEXT} textAnchor="end">
            {formatDate(points[last].date)}
          </text>

          {hover !== null && (
            <line x1={xs[hover]} x2={xs[hover]} y1={PAD.top} y2={H - PAD.bottom} stroke={AXIS_TEXT} strokeWidth={1} />
          )}

          <path d={path} fill="none" stroke={LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) => (
            <circle
              key={i}
              cx={xs[i]}
              cy={y(p.kg)}
              r={hover === i ? 5.5 : 4}
              fill={LINE}
              stroke="#ffffff"
              strokeWidth={2}
            />
          ))}
          {/* Latest value, labelled at the end of the line. */}
          <text x={xs[last] + 9} y={y(points[last].kg)} dy="0.32em" fontSize={11} fontWeight={600} fill="#18181b">
            {points[last].kg}
          </text>
        </svg>

        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-0 rounded-md border bg-white px-2 py-1 text-xs shadow-sm"
            style={{
              left: `${(xs[hover] / W) * 100}%`,
              transform: xs[hover] > W / 2 ? "translateX(calc(-100% - 8px))" : "translateX(8px)",
            }}
          >
            <div className="font-semibold tabular-nums">{h.kg} kg</div>
            <div className="text-muted-foreground">{formatDate(h.date)}</div>
          </div>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-xs text-muted-foreground">Show as table</summary>
        <table className="mt-1 w-full">
          <tbody className="divide-y">
            {[...points].reverse().map((p, i) => (
              <tr key={i}>
                <td className="py-1">{formatDate(p.date)}</td>
                <td className="py-1 text-right tabular-nums">{p.kg} kg</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
