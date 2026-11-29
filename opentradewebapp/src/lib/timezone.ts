import type { Time, TickMarkType } from 'lightweight-charts';
import type { Timeframe } from '@/types/trading';
import { parseTimeframe } from './timeframes';

export interface TimezoneOption {
  id: string; // 'local' or IANA timezone name
  label: string;
  shortName: string;
  region: string;
}

export const DEFAULT_FAVORITE_TIMEZONES: string[] = ['local', 'Etc/UTC'];

export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  { id: 'local', label: 'System Timezone (Default)', shortName: 'Local', region: 'Local' },
  { id: 'Etc/UTC', label: 'UTC', shortName: 'UTC', region: 'Global' },
  { id: 'Asia/Kolkata', label: 'Kolkata / Mumbai (IST)', shortName: 'Kolkata', region: 'Asia' },
  { id: 'America/New_York', label: 'New York (EST/EDT)', shortName: 'New York', region: 'Americas' },
  { id: 'America/Chicago', label: 'Chicago (CST/CDT)', shortName: 'Chicago', region: 'Americas' },
  { id: 'America/Denver', label: 'Denver (MST/MDT)', shortName: 'Denver', region: 'Americas' },
  { id: 'America/Los_Angeles', label: 'Los Angeles (PST/PDT)', shortName: 'Los Angeles', region: 'Americas' },
  { id: 'America/Toronto', label: 'Toronto', shortName: 'Toronto', region: 'Americas' },
  { id: 'America/Vancouver', label: 'Vancouver', shortName: 'Vancouver', region: 'Americas' },
  { id: 'America/Mexico_City', label: 'Mexico City', shortName: 'Mexico City', region: 'Americas' },
  { id: 'America/Sao_Paulo', label: 'Sao Paulo', shortName: 'Sao Paulo', region: 'Americas' },
  { id: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires', shortName: 'Buenos Aires', region: 'Americas' },
  { id: 'Europe/London', label: 'London (GMT/BST)', shortName: 'London', region: 'Europe' },
  { id: 'Europe/Berlin', label: 'Frankfurt / Berlin (CET)', shortName: 'Berlin', region: 'Europe' },
  { id: 'Europe/Zurich', label: 'Zurich', shortName: 'Zurich', region: 'Europe' },
  { id: 'Europe/Paris', label: 'Paris (CET)', shortName: 'Paris', region: 'Europe' },
  { id: 'Europe/Madrid', label: 'Madrid', shortName: 'Madrid', region: 'Europe' },
  { id: 'Europe/Stockholm', label: 'Stockholm', shortName: 'Stockholm', region: 'Europe' },
  { id: 'Europe/Athens', label: 'Athens (EET)', shortName: 'Athens', region: 'Europe' },
  { id: 'Europe/Istanbul', label: 'Istanbul (TRT)', shortName: 'Istanbul', region: 'Europe' },
  { id: 'Africa/Johannesburg', label: 'Johannesburg (SAST)', shortName: 'Johannesburg', region: 'Africa' },
  { id: 'Asia/Dubai', label: 'Dubai (GST)', shortName: 'Dubai', region: 'Middle East' },
  { id: 'Asia/Riyadh', label: 'Riyadh (AST)', shortName: 'Riyadh', region: 'Middle East' },
  { id: 'Asia/Karachi', label: 'Karachi (PKT)', shortName: 'Karachi', region: 'Asia' },
  { id: 'Asia/Dhaka', label: 'Dhaka (BST)', shortName: 'Dhaka', region: 'Asia' },
  { id: 'Asia/Bangkok', label: 'Bangkok (ICT)', shortName: 'Bangkok', region: 'Asia' },
  { id: 'Asia/Jakarta', label: 'Jakarta (WIB)', shortName: 'Jakarta', region: 'Asia' },
  { id: 'Asia/Singapore', label: 'Singapore (SGT)', shortName: 'Singapore', region: 'Asia' },
  { id: 'Asia/Hong_Kong', label: 'Hong Kong (HKT)', shortName: 'Hong Kong', region: 'Asia' },
  { id: 'Asia/Shanghai', label: 'Shanghai (CST)', shortName: 'Shanghai', region: 'Asia' },
  { id: 'Asia/Taipei', label: 'Taipei', shortName: 'Taipei', region: 'Asia' },
  { id: 'Asia/Tokyo', label: 'Tokyo (JST)', shortName: 'Tokyo', region: 'Asia' },
  { id: 'Asia/Seoul', label: 'Seoul (KST)', shortName: 'Seoul', region: 'Asia' },
  { id: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)', shortName: 'Sydney', region: 'Oceania' },
  { id: 'Pacific/Auckland', label: 'Auckland (NZST)', shortName: 'Auckland', region: 'Oceania' },
];

const LEGACY_TZ_ALIASES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Europe/Kiev': 'Europe/Kyiv',
  'Asia/Katmandu': 'Asia/Kathmandu',
};

export function normalizeTimezoneDisplay(tz: string): string {
  return LEGACY_TZ_ALIASES[tz] || tz;
}

export function getTimezoneOption(tzId: string): TimezoneOption | undefined {
  return TIMEZONE_OPTIONS.find((opt) => opt.id === tzId);
}

/**
 * Returns a clean, readable short city/code name for a timezone (e.g. "Kolkata", "New York", "UTC").
 */
export function getTimezoneShortName(tzId: string, resolvedTz?: string): string {
  const target = tzId === 'local' ? resolvedTz || getBrowserTimezone() : tzId;
  if (target === 'Etc/UTC' || target === 'UTC') return 'UTC';
  const exact = TIMEZONE_OPTIONS.find((o) => o.id === target);
  if (exact) return exact.shortName;
  const parts = target.split('/');
  const city = parts[parts.length - 1] || target;
  return city.replace(/_/g, ' ');
}

export function getTimezoneDisplayLabel(tzId: string, resolvedTz?: string): string {
  const opt = getTimezoneOption(tzId);
  if (tzId === 'local') {
    const city = getTimezoneShortName('local', resolvedTz);
    return `${city} (Auto)`;
  }
  return opt?.label ?? getTimezoneShortName(tzId, resolvedTz);
}

export function getBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && typeof tz === 'string') return normalizeTimezoneDisplay(tz);
  } catch {
    // ignore
  }
  return 'Etc/UTC';
}

export function resolveTimezone(tz: string | undefined | null): string {
  if (!tz || tz === 'local') return getBrowserTimezone();
  return tz;
}

export function isDailyOrHigherTimeframe(tf: Timeframe): boolean {
  const parsed = parseTimeframe(tf);
  if (parsed) {
    return parsed.unit === 'D' || parsed.unit === 'W' || parsed.unit === 'M';
  }
  return tf === '1D' || tf === '1W' || tf === '1M';
}

export function isSecondTimeframe(tf: Timeframe): boolean {
  const parsed = parseTimeframe(tf);
  if (parsed) {
    return parsed.unit === 's';
  }
  return tf === '1s' || tf === '5s' || tf === '15s' || tf === '30s';
}

export function timeToUnixSeconds(time: Time): number {
  if (typeof time === 'number') return time;
  if (typeof time === 'string') {
    const ms = Date.parse(time);
    return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
  }
  // BusinessDay object { year, month, day }
  return Math.floor(Date.UTC(time.year, time.month - 1, time.day) / 1000);
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(tz: string): Intl.DateTimeFormat {
  let fmt = partsFormatterCache.get(tz);
  if (!fmt) {
    try {
      fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Etc/UTC',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
    }
    partsFormatterCache.set(tz, fmt);
  }
  return fmt;
}

export interface ZonedDateParts {
  year: string;
  yearShort: string;
  month: string; // e.g. 'Nov'
  day: string; // e.g. '29'
  dayNum: number;
  hour: string; // e.g. '18'
  minute: string; // e.g. '45'
  second: string; // e.g. '06'
  hourNum: number;
  minuteNum: number;
  secondNum: number;
}

export function getZonedParts(unixSec: number, tz: string): ZonedDateParts {
  const safeTz = resolveTimezone(tz);
  const fmt = getPartsFormatter(safeTz);
  const parts = fmt.formatToParts(new Date(unixSec * 1000));
  let year = '2026';
  let month = 'Jan';
  let day = '01';
  let hour = '00';
  let minute = '00';
  let second = '00';
  for (const p of parts) {
    if (p.type === 'year') year = p.value;
    else if (p.type === 'month') month = p.value;
    else if (p.type === 'day') day = p.value;
    else if (p.type === 'hour') hour = p.value === '24' ? '00' : p.value;
    else if (p.type === 'minute') minute = p.value;
    else if (p.type === 'second') second = p.value;
  }
  return {
    year,
    yearShort: year.slice(-2),
    month,
    day,
    dayNum: parseInt(day, 10) || 1,
    hour,
    minute,
    second,
    hourNum: parseInt(hour, 10) || 0,
    minuteNum: parseInt(minute, 10) || 0,
    secondNum: parseInt(second, 10) || 0,
  };
}

/**
 * Returns TradingView-style offset string for any IANA timezone (e.g. "UTC+5:30", "UTC-5", "UTC").
 */
export function getTimezoneOffsetLabel(tz: string, date: Date = new Date()): string {
  const safeTz = resolveTimezone(tz);
  if (safeTz === 'Etc/UTC' || safeTz === 'UTC') return 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    if (tzName === 'GMT' || tzName === 'UTC') return 'UTC';
    if (tzName.startsWith('GMT')) {
      return tzName.replace(/^GMT/, 'UTC');
    }
    return tzName || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Live ticking bottom-bar clock formatted in the selected timezone: "18:45:06 (UTC+5:30)"
 */
export function formatClockInTimezone(tz: string, date: Date = new Date()): string {
  const unixSec = Math.floor(date.getTime() / 1000);
  const p = getZonedParts(unixSec, tz);
  const offset = getTimezoneOffsetLabel(tz, date);
  return `${p.hour}:${p.minute}:${p.second} (${offset})`;
}

/**
 * Crosshair bottom-axis pill formatter (TradingView format):
 * - 1D / 1W / 1M -> "29 Nov '26"
 * - 1s / 5s / 15s / 30s -> "29 Nov '26  18:45:12"
 * - 1m..4h -> "29 Nov '26  18:45"
 */
export function formatCrosshairTime(time: Time, tz: string, timeframe: Timeframe): string {
  const unixSec = timeToUnixSeconds(time);
  const p = getZonedParts(unixSec, tz);
  if (isDailyOrHigherTimeframe(timeframe)) {
    return `${p.day} ${p.month} '${p.yearShort}`;
  }
  if (isSecondTimeframe(timeframe)) {
    return `${p.day} ${p.month} '${p.yearShort}  ${p.hour}:${p.minute}:${p.second}`;
  }
  return `${p.day} ${p.month} '${p.yearShort}  ${p.hour}:${p.minute}`;
}

/**
 * X-axis tick mark formatter converted to the user's selected timezone.
 * Correctly handles non-UTC day boundaries (e.g. UTC+5:30 IST) so that
 * 05:30 IST (00:00 UTC) displays "05:30" and 00:00 IST (18:30 UTC) displays the new date!
 */
export function formatTickMark(
  time: Time,
  tickMarkType: TickMarkType,
  tz: string,
  timeframe: Timeframe
): string {
  const unixSec = timeToUnixSeconds(time);
  const p = getZonedParts(unixSec, tz);

  // TickMarkType values in lightweight-charts v4:
  // 0 = Year, 1 = Month, 2 = DayOfMonth, 3 = Time, 4 = TimeWithSeconds
  if (isDailyOrHigherTimeframe(timeframe)) {
    if (tickMarkType === 0) return p.year;
    if (tickMarkType === 1) return p.month;
    return `${p.dayNum}`;
  }

  // Intraday & second timeframes
  const isLocalMidnight = p.hourNum === 0 && p.minuteNum === 0 && p.secondNum === 0;
  if (isLocalMidnight) {
    if (p.dayNum === 1 && p.month === 'Jan') return p.year;
    if (p.dayNum === 1) return p.month;
    return `${p.dayNum} ${p.month}`;
  }

  if (tickMarkType === 0) return `${p.dayNum} ${p.month} '${p.yearShort}`;
  if (tickMarkType === 1) return `${p.dayNum} ${p.month}`;
  if (tickMarkType === 2) return `${p.dayNum} ${p.month} ${p.hour}:${p.minute}`;

  if (isSecondTimeframe(timeframe) || tickMarkType === 4) {
    return `${p.hour}:${p.minute}:${p.second}`;
  }

  return `${p.hour}:${p.minute}`;
}

/**
 * General date + time formatter in the selected timezone (Data Window, Replay Bar, CSV, Toasts).
 */
export function formatDateTimeInTimezone(
  unixSec: number,
  tz: string,
  includeSeconds = false
): string {
  const p = getZonedParts(unixSec, tz);
  const timeStr = includeSeconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
  return `${p.day} ${p.month} ${p.year} ${timeStr}`;
}

export function formatTimeOnlyInTimezone(
  unixSec: number,
  tz: string,
  includeSeconds = true
): string {
  const p = getZonedParts(unixSec, tz);
  return includeSeconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
}

export function formatDateOnlyInTimezone(unixSec: number, tz: string): string {
  const p = getZonedParts(unixSec, tz);
  return `${p.day} ${p.month} ${p.year}`;
}
