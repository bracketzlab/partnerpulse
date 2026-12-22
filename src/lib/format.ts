import { format, formatDistanceToNowStrict } from "date-fns";

export function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: Date | string | null | undefined, fallback = "—"): string {
  const date = toDate(value);
  if (!date) return fallback;
  return format(date, "d MMM yyyy");
}

export function formatDateTime(value: Date | string | null | undefined, fallback = "—"): string {
  const date = toDate(value);
  if (!date) return fallback;
  return format(date, "d MMM yyyy, HH:mm");
}

export function formatTime(value: Date | string | null | undefined, fallback = "—"): string {
  const date = toDate(value);
  if (!date) return fallback;
  return format(date, "HH:mm");
}

export function formatRelative(value: Date | string | null | undefined, fallback = "—"): string {
  const date = toDate(value);
  if (!date) return fallback;
  try {
    return formatDistanceToNowStrict(date, { addSuffix: true });
  } catch {
    return fallback;
  }
}

export function formatNumber(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "0";
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatPercent(value: number, fractionDigits = 1): string {
  if (!Number.isFinite(value)) return "0%";
  return `${value.toFixed(fractionDigits)}%`;
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return (part / total) * 100;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function toDateTimeLocalValue(value: Date | string | null | undefined): string {
  const date = toDate(value);
  if (!date) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
