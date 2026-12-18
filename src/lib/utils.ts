import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const SIDEBAR_COOKIE_NAME = "peacelens_sidebar";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;
const SHORT_MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format tanggal/jam secara deterministik pada zona WIB (UTC+7) tanpa bergantung
 * pada TZ proses Node maupun versi ICU browser agar SSR dan hidrasi selalu identik.
 */
export function formatWibDate(
  value: string | Date,
  locale: "id" | "en",
  options?: { includeTime?: boolean },
): string {
  const date = value instanceof Date ? value : new Date(value);
  const ts = date.getTime();
  if (Number.isNaN(ts)) return "-";

  const wib = new Date(ts + WIB_OFFSET_MS);
  const day = wib.getUTCDate();
  const months = locale === "en" ? SHORT_MONTHS_EN : SHORT_MONTHS_ID;
  const month = months[wib.getUTCMonth()] ?? "";
  const year = wib.getUTCFullYear();

  if (!options?.includeTime) {
    return `${day} ${month} ${year}`;
  }

  const hours = String(wib.getUTCHours()).padStart(2, "0");
  const minutes = String(wib.getUTCMinutes()).padStart(2, "0");
  const timeSep = locale === "en" ? ":" : ".";
  return `${day} ${month} ${year}, ${hours}${timeSep}${minutes}`;
}

/**
 * Format angka bulat dengan pemisah ribuan konsisten antara server dan browser.
 */
export function formatInteger(value: number, locale: "id" | "en"): string {
  const safe = Number.isFinite(value) ? Math.trunc(value) : 0;
  const sep = locale === "en" ? "," : ".";
  return String(safe).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}
