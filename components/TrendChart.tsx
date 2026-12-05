"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type ChartPoint = { day: string; value: number | null };

/** Um ponto já pronto para desenhar. `since` marca a média de um intervalo sem coleta (cron falhou). */
type Datum = { day: string; value: number; since?: string };

const full = new Intl.NumberFormat("pt-BR");
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const fmtNum = (n: number) => (Math.abs(n) < 10000 ? full.format(n) : compact.format(n));
const fmtDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;

/**
 * Converte valores acumulados em ganho por dia (diferença entre snapshots seguidos).
 * Se faltou coleta em algum dia, o ganho do intervalo vira média diária, para não
 * aparecer como um pico falso.
 */
function toDaily(points: ChartPoint[]): Datum[] {
  const valid = points.filter((p): p is { day: string; value: number } => p.value != null);
  const out: Datum[] = [];
  for (let i = 1; i < valid.length; i++) {
    const prev = valid[i - 1];
    const cur = valid[i];
    const gap = dayNum(cur.day) - dayNum(prev.day);
    out.push({
      day: cur.day,
      value: gap > 1 ? Math.round((cur.value - prev.value) / gap) : cur.value - prev.value,
      since: gap > 1 ? prev.day : undefined,
    });
  }
  return out;
}

/** Marcas "redondas" para o eixo Y, sempre incluindo o zero quando faz sentido. */
function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) {
    const pad = Math.max(1, Math.abs(max) * 0.1);
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v / step) * step);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

const HEIGHT = 180;
const M = { top: 12, right: 12, bottom: 24, left: 48 };

export function TrendChart({
  title,
  points,
  mode,
  unit,
  note,
}: {
  title: string;
  points: ChartPoint[];
  /** "total": linha do valor acumulado. "diario": colunas com o ganho de cada dia. */
  mode: "total" | "diario";
  /** Palavra do tooltip, ex.: "views", "seguidores". */
  unit: string;
  note?: string;
}) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data: Datum[] = useMemo(
    () =>
      mode === "diario"
        ? toDaily(points)
        : points.filter((p): p is Datum => p.value != null).map((p) => ({ day: p.day, value: p.value })),
    [points, mode],
  );

  const enough = mode === "diario" ? data.length >= 1 : data.length >= 2;

  const header = (
    <div className="mb-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {note && <p className="text-xs text-zinc-500">{note}</p>}
    </div>
  );

  if (!enough) {
    return (
      <figure className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        {header}
        <p className="py-6 text-sm text-zinc-500">
          Ainda não há histórico suficiente. O gráfico aparece depois de dois dias de coleta.
        </p>
      </figure>
    );
  }

  const values = data.map((d) => d.value);
  const lo = mode === "diario" ? Math.min(0, ...values) : Math.min(...values);
  const hi = mode === "diario" ? Math.max(0, ...values) : Math.max(...values);
  const ticks = niceTicks(lo, hi);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];

  const innerW = width - M.left - M.right;
  const innerH = HEIGHT - M.top - M.bottom;
  const y = (v: number) => M.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH;

  // Eixo X por data real, para buracos de coleta aparecerem como buracos.
  const d0 = dayNum(data[0].day);
  const d1 = dayNum(data[data.length - 1].day);
  const span = Math.max(1, d1 - d0);
  const slot = mode === "diario" ? innerW / (span + 1) : 0;
  const x = (day: string) =>
    mode === "diario" ? M.left + (dayNum(day) - d0 + 0.5) * slot : M.left + ((dayNum(day) - d0) / span) * innerW;
  const barW = Math.max(1, Math.min(24, slot - 2));

  // Rótulos do eixo X: primeiro, último e alguns no meio, sem encostar.
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor(innerW / 64))));
  const xLabels = data.filter((_, i) => i === 0 || i === data.length - 1 || i % labelEvery === 0);
  const lastLabelX = x(data[data.length - 1].day);
  const shownLabels = xLabels.filter((d, i, arr) => i === arr.length - 1 || lastLabelX - x(d.day) > 64);

  const path = data.map((d, i) => `${i ? "L" : "M"}${x(d.day).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
  const area = `${path}L${x(data[data.length - 1].day).toFixed(1)},${y(yMin)}L${x(data[0].day).toFixed(1)},${y(yMin)}Z`;

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left + M.left;
    let best = 0;
    for (let i = 1; i < data.length; i++) {
      if (Math.abs(x(data[i].day) - px) < Math.abs(x(data[best].day) - px)) best = i;
    }
    setHover(best);
  };

  const active = hover != null ? data[hover] : null;
  const last = data[data.length - 1];
  const sign = (n: number) => (mode === "diario" && n > 0 ? "+" : "");

  return (
    <figure className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
      {header}
      <div ref={wrap} className="relative">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-labelledby={`${id}-desc`}
          className="block touch-pan-y select-none"
        >
          <desc id={`${id}-desc`}>
            {title}: de {fmtDay(data[0].day)} a {fmtDay(last.day)}, último valor {sign(last.value)}
            {fmtNum(last.value)} {unit}.
          </desc>

          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={width - M.right}
                y1={y(t)}
                y2={y(t)}
                className={t === 0 ? "stroke-zinc-300 dark:stroke-zinc-700" : "stroke-zinc-200 dark:stroke-zinc-800"}
                strokeWidth={1}
              />
              <text
                x={M.left - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-zinc-500 text-[11px] tabular-nums"
              >
                {fmtNum(t)}
              </text>
            </g>
          ))}

          {shownLabels.map((d, i) => (
            <text
              key={d.day}
              x={x(d.day)}
              y={HEIGHT - 6}
              textAnchor={
                i === 0 && x(d.day) - M.left < 20
                  ? "start"
                  : i === shownLabels.length - 1 && width - M.right - x(d.day) < 20
                    ? "end"
                    : "middle"
              }
              className="fill-zinc-500 text-[11px] tabular-nums"
            >
              {fmtDay(d.day)}
            </text>
          ))}

          {mode === "total" ? (
            <>
              <path d={area} className="fill-emerald-600/10 dark:fill-emerald-500/10" />
              <path
                d={path}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="stroke-emerald-600 dark:stroke-emerald-500"
              />
              <circle
                cx={x(last.day)}
                cy={y(last.value)}
                r={4}
                strokeWidth={2}
                className="fill-emerald-600 stroke-background dark:fill-emerald-500"
              />
            </>
          ) : (
            data.map((d, i) => {
              const top = y(Math.max(0, d.value));
              const h = Math.max(1, Math.abs(y(d.value) - y(0)));
              const r = Math.min(4, barW / 2, h);
              const cx = x(d.day) - barW / 2;
              // Canto arredondado só na ponta do dado; reto na linha de base.
              const up = d.value >= 0;
              const p = up
                ? `M${cx},${top + h}V${top + r}Q${cx},${top} ${cx + r},${top}H${cx + barW - r}Q${cx + barW},${top} ${cx + barW},${top + r}V${top + h}Z`
                : `M${cx},${top}V${top + h - r}Q${cx},${top + h} ${cx + r},${top + h}H${cx + barW - r}Q${cx + barW},${top + h} ${cx + barW},${top + h - r}V${top}Z`;
              return (
                <path
                  key={d.day}
                  d={p}
                  className={`fill-emerald-600 dark:fill-emerald-500 ${hover != null && hover !== i ? "opacity-60" : ""}`}
                />
              );
            })
          )}

          {active && (
            <>
              <line
                x1={x(active.day)}
                x2={x(active.day)}
                y1={M.top}
                y2={M.top + innerH}
                strokeWidth={1}
                className="stroke-zinc-400 dark:stroke-zinc-500"
              />
              {mode === "total" && (
                <circle
                  cx={x(active.day)}
                  cy={y(active.value)}
                  r={4}
                  strokeWidth={2}
                  className="fill-emerald-600 stroke-background dark:fill-emerald-500"
                />
              )}
            </>
          )}

          <rect
            x={M.left}
            y={M.top}
            width={innerW}
            height={innerH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        {active && (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-lg border border-zinc-200 bg-background px-3 py-2 text-xs shadow-sm dark:border-zinc-700"
            style={{
              left: Math.min(Math.max(0, x(active.day) - 70), width - 150),
              width: 140,
            }}
          >
            <div className="text-sm font-semibold tabular-nums">
              {sign(active.value)}
              {fmtNum(active.value)}
            </div>
            <div className="flex items-center gap-1.5 text-zinc-500">
              <span className="inline-block h-0.5 w-3 rounded bg-emerald-600 dark:bg-emerald-500" />
              {unit} · {active.since ? `média/dia ${fmtDay(active.since)}–${fmtDay(active.day)}` : fmtDay(active.day)}
            </div>
          </div>
        )}
      </div>

      <details className="mt-2 text-xs text-zinc-500">
        <summary className="cursor-pointer">Ver em tabela</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead>
            <tr className="text-left">
              <th className="py-1 font-medium">Dia</th>
              <th className="py-1 text-right font-medium">{mode === "diario" ? `Ganho (${unit})` : unit}</th>
            </tr>
          </thead>
          <tbody>
            {[...data].reverse().map((d) => (
              <tr key={d.day} className="border-t border-zinc-200 dark:border-zinc-800">
                <td className="py-1">{d.since ? `${fmtDay(d.since)}–${fmtDay(d.day)} (média/dia)` : fmtDay(d.day)}</td>
                <td className="py-1 text-right text-foreground">
                  {sign(d.value)}
                  {full.format(d.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
