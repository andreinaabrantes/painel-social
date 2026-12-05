import { TIMEZONE } from "./db";

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("pt-BR");

export const fmt = (n: number | null | undefined) => (n == null ? "—" : n < 10000 ? full.format(n) : compact.format(n));

export const fmtDelta = (n: number | null | undefined) =>
  n == null ? null : `${n > 0 ? "+" : ""}${fmt(n)}`;

export const fmtDate = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: TIMEZONE }).format(d);

export const fmtDateTime = (d: Date | null) =>
  d
    ? new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TIMEZONE,
      }).format(d)
    : "nunca";

export function fmtDuration(s: number | null) {
  if (s == null) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** (curtidas + comentários) / views, em % */
export function engagement(views: number | null, likes: number | null, comments: number | null) {
  if (!views) return "—";
  return `${(((likes ?? 0) + (comments ?? 0)) / views * 100).toFixed(1).replace(".", ",")}%`;
}
