/* format.js - numbers, money, durations and friendly dates */

export const prefs = () => window.UNI || {};

export function money(amount) {
  const symbol = prefs().currency || "₹";
  const n = Number(amount) || 0;
  const locale = symbol === "₹" ? "en-IN" : "en-US";
  const text = Math.abs(n).toLocaleString(locale, { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
  return `${n < 0 ? "-" : ""}${symbol}${text}`;
}

export function duration(hours) {
  const minutes = Math.round((hours || 0) * 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const clock = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export const num = (value, digits = 1) => (value === null || value === undefined ? "–" : Number(value).toFixed(digits).replace(/\.0+$/, ""));
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

export function parseDay(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); }
export function toISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export const todayISO = () => toISO(new Date());

export function friendlyDay(iso) {
  const day = parseDay(iso), today = parseDay(todayISO());
  const diff = Math.round((today - day) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return day.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}
export const weekdayLetter = (iso) => parseDay(iso).toLocaleDateString(undefined, { weekday: "short" }).slice(0, 3);

export function greeting(hour = new Date().getHours()) {
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 22) return "Good evening";
  return "Good night";
}

export const nowClock = () => new Date().toTimeString().slice(0, 5);
