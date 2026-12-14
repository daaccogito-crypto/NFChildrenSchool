export const SCHOOL_TIMEZONE = "America/Recife";

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_REGEX = /^(\d{4})-(\d{2})$/;

export interface RecifeTimestamp {
  dataRegistro: string; // YYYY-MM-DD
  horaRegistro: string; // HH:MM:SS
  utcSqlDatetime: string; // YYYY-MM-DD HH:MM:SS (UTC, compatible with SQLite datetime('now'))
}

export function getRecifeNow(now: Date = new Date()): RecifeTimestamp {
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SCHOOL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const lookup = (type: Intl.DateTimeFormatPartTypes): string =>
    dateParts.find((part) => part.type === type)?.value ?? "00";

  const year = lookup("year");
  const month = lookup("month");
  const day = lookup("day");
  const hour = lookup("hour") === "24" ? "00" : lookup("hour");
  const minute = lookup("minute");
  const second = lookup("second");

  const utcSqlDatetime = now.toISOString().slice(0, 19).replace("T", " ");

  return {
    dataRegistro: `${year}-${month}-${day}`,
    horaRegistro: `${hour}:${minute}:${second}`,
    utcSqlDatetime,
  };
}

export function parseUtcSqlDatetime(value: string): Date | null {
  if (!value) return null;
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const withZone = normalized.endsWith("Z") ? normalized : `${normalized}Z`;
  const parsed = new Date(withZone);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isValidDateString(dateStr: string): boolean {
  const match = DATE_REGEX.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function isFutureDateInRecife(
  dateStr: string,
  now: Date = new Date(),
): boolean {
  const today = getRecifeNow(now).dataRegistro;
  return dateStr > today;
}

export function formatTimeHHMM(
  horaRegistro: string | null | undefined,
): string | null {
  if (!horaRegistro) return null;
  const match = /^(\d{2}):(\d{2})/.exec(horaRegistro.trim());
  if (!match) return horaRegistro;
  return `${match[1]}:${match[2]}`;
}

export function formatFullDatePtBr(dateStr: string): string {
  const match = DATE_REGEX.exec(dateStr);
  if (!match) return dateStr;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));

  const formatted = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export interface WeekDateRange {
  startDate: string;
  endDate: string;
  label: string;
  slug: string;
  hasDays: boolean;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getWeekDateRange(
  mes: string,
  semana: string,
): WeekDateRange | null {
  const match = MONTH_REGEX.exec(mes.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;

  const lastDay = getDaysInMonth(year, month);
  const pad = (n: number) => String(n).padStart(2, "0");
  const prefix = `${year}-${pad(month)}`;
  const normalizedWeek = semana.trim().toLowerCase();

  if (normalizedWeek === "todas" || normalizedWeek === "all") {
    return {
      startDate: `${prefix}-01`,
      endDate: `${prefix}-${pad(lastDay)}`,
      label: "Todas as semanas",
      slug: "todas",
      hasDays: true,
    };
  }

  const weekMap: Record<string, { start: number; end: number; num: string }> = {
    "1": { start: 1, end: 7, num: "1" },
    "2": { start: 8, end: 14, num: "2" },
    "3": { start: 15, end: 21, num: "3" },
    "4": { start: 22, end: 28, num: "4" },
    "5": { start: 29, end: lastDay, num: "5" },
  };

  const bounds = weekMap[normalizedWeek];
  if (!bounds) return null;

  if (bounds.start > lastDay) {
    return {
      startDate: `${prefix}-${pad(lastDay)}`,
      endDate: `${prefix}-${pad(lastDay)}`,
      label: `Semana ${bounds.num}`,
      slug: `semana-${bounds.num}`,
      hasDays: false,
    };
  }

  const clampedEnd = Math.min(bounds.end, lastDay);
  return {
    startDate: `${prefix}-${pad(bounds.start)}`,
    endDate: `${prefix}-${pad(clampedEnd)}`,
    label: `Semana ${bounds.num}`,
    slug: `semana-${bounds.num}`,
    hasDays: true,
  };
}
