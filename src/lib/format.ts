import type { CurrencyCode } from "../types/domain";

/**
 * Formats currency following European Spanish conventions (e.g. 1.234,56 €).
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode = "EUR",
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/**
 * Formats an ISO date string (YYYY-MM-DD) in Spanish European format (DD/MM/YYYY).
 */
export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "Sin fecha";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

/**
 * Formats an ISO date string into a readable Spanish label (e.g. "27 dic 2026").
 */
export function formatHumanDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "Sin fecha";
  const date = parseLocalDate(isoDate);
  if (!date) return isoDate;
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/**
 * Full current date header in Spanish (e.g. "Domingo, 27 de diciembre").
 */
export function formatTodayHeader(now: Date = new Date()): string {
  const raw = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/**
 * Time-appropriate Spanish greeting.
 */
export function getGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 6 && hour < 13) return "Buenos días";
  if (hour >= 13 && hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

/**
 * Returns today's date in YYYY-MM-DD using local timezone.
 */
export function getTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Returns YYYY-MM for a Date.
 */
export function getMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Formats a YYYY-MM month key into Spanish (e.g. "Diciembre 2026").
 */
export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return monthKey;
  const date = new Date(y, m - 1, 1);
  const raw = new Intl.DateTimeFormat("es-ES", {
    month: "long",
    year: "numeric",
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

const SHORT_MONTHS_ES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

/**
 * Formats a YYYY-MM month key into a consistent 3-letter Spanish month (e.g. "Sep", "Dic").
 */
export function formatShortMonth(monthKey: string): string {
  const [, mStr] = monthKey.split("-");
  const m = Number(mStr);
  if (!m || m < 1 || m > 12) return monthKey;
  return SHORT_MONTHS_ES[m - 1];
}

/**
 * Formats Spanish singular/plural counts cleanly (e.g. "1 tarea" vs "3 tareas").
 */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Parses European/Spanish or US decimal input (accepts "12,50", "12.50", "1.234,50").
 */
export function parseDecimalInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/[€$£]/g, "");
  if (!cleaned) return Number.NaN;
  // If both "." and "," appear, determine which is the decimal separator by last index
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      // European format: 1.234,56
      normalized = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      // US format: 1,234.56
      normalized = cleaned.replace(/,/g, "");
    }
  } else if (lastComma !== -1) {
    normalized = cleaned.replace(",", ".");
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : Number.NaN;
}

/**
 * Safely parses YYYY-MM-DD as local midnight to avoid UTC off-by-one shifts.
 */
export function parseLocalDate(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Adds N calendar months while clamping end-of-month dates (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
export function addMonthsClamped(base: Date, months: number): Date {
  const totalMonths = base.getFullYear() * 12 + base.getMonth() + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(base.getDate(), maxDay);
  return new Date(targetYear, targetMonth, clampedDay);
}

/**
 * Adds N calendar years while clamping Feb 29 on non-leap years to Feb 28.
 */
export function addYearsClamped(base: Date, years: number): Date {
  return addMonthsClamped(base, years * 12);
}

/**
 * Computes whole days between two YYYY-MM-DD strings (target - base).
 */
export function diffDays(baseIso: string, targetIso: string): number {
  const a = parseLocalDate(baseIso);
  const b = parseLocalDate(targetIso);
  if (!a || !b) return 0;
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}

/**
 * Advances an ISO date string by a recurrence cadence without end-of-month overflow.
 */
export function addRecurrenceDate(
  isoDate: string,
  recurrence: "diaria" | "semanal" | "mensual" | "anual",
): string {
  const base = parseLocalDate(isoDate) ?? new Date();
  let next: Date;
  switch (recurrence) {
    case "diaria":
      next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1);
      break;
    case "semanal":
      next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 7);
      break;
    case "mensual":
      next = addMonthsClamped(base, 1);
      break;
    case "anual":
      next = addYearsClamped(base, 1);
      break;
  }
  return getTodayIso(next);
}

/**
 * Validates that a URL uses strict https:// protocol.
 */
export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:";
  } catch {
    return false;
  }
}
