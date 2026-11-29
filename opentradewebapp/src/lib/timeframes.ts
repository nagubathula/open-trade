import { BuiltInTimeframe, Timeframe } from '@/types/trading';

export type TimeframeUnit = 's' | 'm' | 'h' | 'D' | 'W' | 'M';

export interface ParsedTimeframe {
  value: Timeframe;
  amount: number;
  unit: TimeframeUnit;
  seconds: number;
  label: string;
  group: 'Seconds' | 'Minutes' | 'Hours' | 'Days' | 'Weeks' | 'Months';
}

export const DEFAULT_FAVORITE_TIMEFRAMES: Timeframe[] = [
  '1m',
  '5m',
  '15m',
  '1h',
  '4h',
  '1D',
  '1W',
];

export const BUILTIN_TIMEFRAME_SECONDS: Record<BuiltInTimeframe, number> = {
  '1s': 1,
  '5s': 5,
  '15s': 15,
  '30s': 30,
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '4h': 14400,
  '1D': 86400,
  '1W': 604800,
  '1M': 2592000,
};

export const BUILTIN_TIMEFRAMES: BuiltInTimeframe[] = [
  '1s',
  '5s',
  '15s',
  '30s',
  '1m',
  '5m',
  '15m',
  '30m',
  '1h',
  '4h',
  '1D',
  '1W',
  '1M',
];

export const BUILTIN_TIMEFRAME_SET = new Set<string>(BUILTIN_TIMEFRAMES);

export const TIMEFRAME_UNIT_META: Record<
  TimeframeUnit,
  {
    singular: string;
    plural: string;
    group: ParsedTimeframe['group'];
    secondsPerUnit: number;
    maxAmount: number;
  }
> = {
  s: { singular: 'second', plural: 'seconds', group: 'Seconds', secondsPerUnit: 1, maxAmount: 59 },
  m: { singular: 'minute', plural: 'minutes', group: 'Minutes', secondsPerUnit: 60, maxAmount: 1440 },
  h: { singular: 'hour', plural: 'hours', group: 'Hours', secondsPerUnit: 3600, maxAmount: 168 },
  D: { singular: 'day', plural: 'days', group: 'Days', secondsPerUnit: 86400, maxAmount: 365 },
  W: { singular: 'week', plural: 'weeks', group: 'Weeks', secondsPerUnit: 604800, maxAmount: 52 },
  M: { singular: 'month', plural: 'months', group: 'Months', secondsPerUnit: 2592000, maxAmount: 60 },
};

export function buildTimeframe(amount: number, unit: TimeframeUnit): ParsedTimeframe | null {
  if (!Number.isInteger(amount) || amount < 1) return null;

  let normalizedAmount = amount;
  let normalizedUnit: TimeframeUnit = unit;

  // Normalize exact whole-hour multiples of minutes >= 60 (TradingView convention: 60 -> 1h, 240 -> 4h)
  if (normalizedUnit === 'm' && normalizedAmount >= 60 && normalizedAmount % 60 === 0) {
    const hrs = normalizedAmount / 60;
    if (hrs <= TIMEFRAME_UNIT_META.h.maxAmount) {
      normalizedAmount = hrs;
      normalizedUnit = 'h';
    }
  }

  const meta = TIMEFRAME_UNIT_META[normalizedUnit];
  if (!meta || normalizedAmount > meta.maxAmount) return null;

  const value: Timeframe = `${normalizedAmount}${normalizedUnit}`;
  const label = `${normalizedAmount} ${normalizedAmount === 1 ? meta.singular : meta.plural}`;
  return {
    value,
    amount: normalizedAmount,
    unit: normalizedUnit,
    seconds: normalizedAmount * meta.secondsPerUnit,
    label,
    group: meta.group,
  };
}

/**
 * Parses built-in or custom TradingView-style timeframe strings:
 * - "7" or "7m" or "7 min" -> 7m (7 minutes)
 * - "60" or "1h" -> 1h (1 hour)
 * - "240" or "4h" -> 4h (4 hours)
 * - "10s" -> 10s (10 seconds)
 * - "d" / "1d" / "1D" -> 1D (1 day)
 * - "2D" -> 2D (2 days)
 * - "w" / "1w" / "1W" -> 1W (1 week)
 * - "m" / "1M" / "3M" / "3mo" -> 1M / 3M (months)
 */
export function parseTimeframe(raw: string): ParsedTimeframe | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Single-letter shortcuts (TradingView standard)
  if (trimmed === 'd' || trimmed === 'D') return buildTimeframe(1, 'D');
  if (trimmed === 'w' || trimmed === 'W') return buildTimeframe(1, 'W');
  if (trimmed === 'm' || trimmed === 'M') return buildTimeframe(1, 'M');

  // Pure integer -> minutes (e.g. "7" -> 7m, "60" -> 1h, "240" -> 4h)
  if (/^\d+$/.test(trimmed)) {
    const n = parseInt(trimmed, 10);
    return buildTimeframe(n, 'm');
  }

  // Number + unit suffix (allow optional space like "7 min" or "7m")
  const match = trimmed.match(/^(\d+)\s*([a-zA-Z]+)$/);
  if (!match) return null;

  const amount = parseInt(match[1], 10);
  const rawUnit = match[2];

  // Case-sensitive 'M' = Month, 'm' = minute
  let unit: TimeframeUnit | null = null;
  if (rawUnit === 'M') {
    unit = 'M';
  } else if (rawUnit === 'm') {
    unit = 'm';
  } else {
    const lower = rawUnit.toLowerCase();
    if (lower === 's' || lower === 'sec' || lower === 'secs' || lower === 'second' || lower === 'seconds') {
      unit = 's';
    } else if (lower === 'min' || lower === 'mins' || lower === 'minute' || lower === 'minutes') {
      unit = 'm';
    } else if (lower === 'h' || lower === 'hr' || lower === 'hrs' || lower === 'hour' || lower === 'hours') {
      unit = 'h';
    } else if (lower === 'd' || lower === 'day' || lower === 'days') {
      unit = 'D';
    } else if (lower === 'w' || lower === 'wk' || lower === 'wks' || lower === 'week' || lower === 'weeks') {
      unit = 'W';
    } else if (lower === 'mo' || lower === 'mos' || lower === 'month' || lower === 'months') {
      unit = 'M';
    }
  }

  if (!unit) return null;
  return buildTimeframe(amount, unit);
}

export function getTimeframeSeconds(tf: Timeframe): number {
  if (tf in BUILTIN_TIMEFRAME_SECONDS) {
    return BUILTIN_TIMEFRAME_SECONDS[tf as BuiltInTimeframe];
  }
  return parseTimeframe(tf)?.seconds ?? 86400;
}

export function getTimeframeLabel(tf: Timeframe): string {
  return parseTimeframe(tf)?.label ?? tf;
}

export function isBuiltInTimeframe(tf: Timeframe): boolean {
  return BUILTIN_TIMEFRAME_SET.has(tf);
}

export function sortTimeframes(tfs: Timeframe[]): Timeframe[] {
  return [...tfs].sort((a, b) => getTimeframeSeconds(a) - getTimeframeSeconds(b));
}

export function getAllTimeframeEntries(customTimeframes: Timeframe[]): Array<{
  value: Timeframe;
  label: string;
  group: ParsedTimeframe['group'];
  isCustom: boolean;
}> {
  const seen = new Set<string>();
  const all: Timeframe[] = [];
  for (const tf of [...BUILTIN_TIMEFRAMES, ...customTimeframes]) {
    const parsed = parseTimeframe(tf);
    if (parsed && !seen.has(parsed.value)) {
      seen.add(parsed.value);
      all.push(parsed.value);
    }
  }
  return sortTimeframes(all).map((tf) => {
    const parsed = parseTimeframe(tf)!;
    return {
      value: parsed.value,
      label: parsed.label,
      group: parsed.group,
      isCustom: !isBuiltInTimeframe(parsed.value),
    };
  });
}
