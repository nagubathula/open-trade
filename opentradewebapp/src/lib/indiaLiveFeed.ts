import { parseTimeframe } from './timeframes';

const INDIA_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};

const NSE_BASE = 'https://www.nseindia.in';
const GROWW_BASE = 'https://groww.in/v1/api';

export interface IndiaCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndiaLiveQuote {
  price: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePercent: number;
  volume: number;
  marketState: string;
  lastTime?: string;
}

const NSE_INDEX_NAMES: Record<string, string> = {
  NIFTY: 'NIFTY 50',
  NIFTY50: 'NIFTY 50',
  CNX500: 'NIFTY 500',
  BANKNIFTY: 'NIFTY BANK',
  FINNIFTY: 'NIFTY FINANCIAL SERVICES',
  MIDCPNIFTY: 'NIFTY MIDCAP SELECT',
  NIFTYNXT50: 'NIFTY NEXT 50',
  INDIAVIX: 'INDIA VIX',
};

const GROWW_INDEX_MAP: Record<string, { exchange: 'NSE' | 'BSE'; growwSymbol: string }> = {
  NIFTY: { exchange: 'NSE', growwSymbol: 'NIFTY' },
  NIFTY50: { exchange: 'NSE', growwSymbol: 'NIFTY' },
  BANKNIFTY: { exchange: 'NSE', growwSymbol: 'BANKNIFTY' },
  FINNIFTY: { exchange: 'NSE', growwSymbol: 'FINNIFTY' },
  MIDCPNIFTY: { exchange: 'NSE', growwSymbol: 'MIDCPNIFTY' },
  SENSEX: { exchange: 'BSE', growwSymbol: '1' },
};

export interface ParsedIndiaTarget {
  exchange: 'NSE' | 'BSE';
  cleanTicker: string;
  growwSymbol: string;
  isIndex: boolean;
  nseIndexName?: string;
}

/**
 * Detects whether a symbol / exchange / tvSymbol belongs to Indian markets (NSE / BSE)
 * and resolves its normalized NSE/BSE ticker & Groww symbol.
 */
export function parseIndiaTarget(params: {
  symbol: string;
  exchange?: string;
  tvSymbol?: string;
  cnbcSymbol?: string;
}): ParsedIndiaTarget | null {
  const sym = (params.symbol || '').trim().toUpperCase();
  const ex = (params.exchange || '').trim().toUpperCase();
  const tv = (params.tvSymbol || '').trim().toUpperCase();
  const cnbc = (params.cnbcSymbol || '').trim().toUpperCase();

  // Exclude MCX commodities (handled separately)
  if (ex === 'MCX' || tv.startsWith('MCX:') || sym.startsWith('MCX:')) {
    return null;
  }

  const rawTicker = sym
    .replace(/^(NSE|BSE):/, '')
    .replace(/\.(NS|BO)$/, '');

  const isKnownIndex = Boolean(GROWW_INDEX_MAP[rawTicker]);
  const isIndia =
    ex === 'NSE' ||
    ex === 'BSE' ||
    sym.endsWith('.NS') ||
    sym.endsWith('.BO') ||
    sym.startsWith('NSE:') ||
    sym.startsWith('BSE:') ||
    tv.startsWith('NSE:') ||
    tv.startsWith('BSE:') ||
    cnbc.endsWith('-IN') ||
    isKnownIndex;

  if (!isIndia || !rawTicker) return null;

  if (GROWW_INDEX_MAP[rawTicker]) {
    const mapped = GROWW_INDEX_MAP[rawTicker];
    return {
      exchange: mapped.exchange,
      cleanTicker: rawTicker,
      growwSymbol: mapped.growwSymbol,
      isIndex: true,
      nseIndexName: NSE_INDEX_NAMES[rawTicker],
    };
  }

  const isBse =
    ex === 'BSE' ||
    sym.endsWith('.BO') ||
    sym.startsWith('BSE:') ||
    tv.startsWith('BSE:');

  // Note: For BSE equities (e.g. BSE:RELIANCE), Groww's NSE CASH feed has live prices under the same NSE symbol
  // unless the ticker is a numeric BSE scrip code (e.g. 500325).
  const isNumericBseCode = /^\d{5,6}$/.test(rawTicker);
  return {
    exchange: isBse && isNumericBseCode ? 'BSE' : 'NSE',
    cleanTicker: rawTicker,
    growwSymbol: rawTicker,
    isIndex: false,
  };
}

let nseCookieCache: { cookie: string; expiresAt: number } | null = null;
let nseAllIndicesCache: {
  byName: Map<string, IndiaLiveQuote>;
  timestamp?: string;
  expiresAt: number;
} | null = null;

async function getNseCookie(signal?: AbortSignal): Promise<string> {
  if (nseCookieCache && nseCookieCache.expiresAt > Date.now()) {
    return nseCookieCache.cookie;
  }
  const res = await fetch(`${NSE_BASE}/option-chain`, {
    headers: {
      ...INDIA_HEADERS,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    signal,
    cache: 'no-store',
  });
  const hdrs = res.headers as Headers & { getSetCookie?: () => string[] };
  const rawCookies =
    typeof hdrs.getSetCookie === 'function'
      ? hdrs.getSetCookie()
      : (res.headers.get('set-cookie') || '').split(/,(?=\s*[^;,\s]+=)/);
  const cookie = rawCookies
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
  if (cookie) {
    nseCookieCache = { cookie, expiresAt: Date.now() + 3 * 60 * 1000 };
  }
  return cookie;
}

/**
 * Fetches live zero-delay NSE India indices (NIFTY 50, NIFTY BANK, FINNIFTY, MIDCPNIFTY, INDIA VIX)
 * directly from https://www.nseindia.in/api/allIndices (cached 3s).
 */
export async function fetchNseLiveIndices(): Promise<Map<string, IndiaLiveQuote>> {
  if (nseAllIndicesCache && nseAllIndicesCache.expiresAt > Date.now()) {
    return nseAllIndicesCache.byName;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const cookie = await getNseCookie(controller.signal);
    const res = await fetch(`${NSE_BASE}/api/allIndices`, {
      headers: {
        ...INDIA_HEADERS,
        Referer: `${NSE_BASE}/option-chain`,
        ...(cookie ? { Cookie: cookie } : {}),
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) return nseAllIndicesCache?.byName ?? new Map();

    const json = (await res.json()) as {
      timestamp?: string;
      data?: Array<{
        index?: string;
        indexSymbol?: string;
        last?: number;
        open?: number;
        high?: number;
        low?: number;
        previousClose?: number;
        variation?: number;
        percentChange?: number;
      }>;
    };

    const byName = new Map<string, IndiaLiveQuote>();
    for (const row of json?.data || []) {
      const idxName = String(row.index || row.indexSymbol || '').toUpperCase();
      const price = Number(row.last);
      if (!idxName || !Number.isFinite(price) || price <= 0) continue;
      const prevClose = Number(row.previousClose) || price;
      const change = Number.isFinite(Number(row.variation))
        ? Number(row.variation)
        : price - prevClose;
      const changePercent = Number.isFinite(Number(row.percentChange))
        ? Number(row.percentChange)
        : prevClose > 0
        ? (change / prevClose) * 100
        : 0;
      byName.set(idxName, {
        price,
        open: Number(row.open) || prevClose,
        high: Number(row.high) || price,
        low: Number(row.low) || price,
        prevClose,
        change,
        changePercent,
        volume: 0,
        marketState: 'OPEN',
        lastTime: json?.timestamp,
      });
    }

    if (byName.size > 0) {
      nseAllIndicesCache = {
        byName,
        timestamp: json?.timestamp,
        expiresAt: Date.now() + 3000,
      };
    }
    return byName;
  } catch {
    clearTimeout(timer);
    return nseAllIndicesCache?.byName ?? new Map();
  }
}

/**
 * Fetches zero-delay real-time LIVE_PRICE quote for an Indian NSE/BSE equity from Groww.
 */
export async function fetchGrowwLiveEquityQuote(
  target: ParsedIndiaTarget
): Promise<IndiaLiveQuote | null> {
  if (target.isIndex) {
    if (target.nseIndexName) {
      const map = await fetchNseLiveIndices();
      return map.get(target.nseIndexName.toUpperCase()) ?? null;
    }
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const url = `${GROWW_BASE}/stocks_data/v1/accord_points/exchange/${target.exchange}/segment/CASH/latest_prices_ohlc/${encodeURIComponent(
      target.growwSymbol
    )}`;
    const res = await fetch(url, {
      headers: INDIA_HEADERS,
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const j = (await res.json()) as {
      ltp?: number;
      open?: number;
      high?: number;
      low?: number;
      close?: number; // Previous trading day close in Groww API
      dayChange?: number;
      dayChangePerc?: number;
      volume?: number;
      lastTradeTime?: number;
    };

    const price = Number(j?.ltp);
    if (!Number.isFinite(price) || price <= 0) return null;

    const prevClose = Number(j?.close) > 0 ? Number(j.close) : price;
    const open = Number(j?.open) > 0 ? Number(j.open) : prevClose;
    const high = Number(j?.high) > 0 ? Number(j.high) : Math.max(open, price);
    const low = Number(j?.low) > 0 ? Number(j.low) : Math.min(open, price);
    const change = Number.isFinite(Number(j?.dayChange)) ? Number(j.dayChange) : price - prevClose;
    const changePercent = Number.isFinite(Number(j?.dayChangePerc))
      ? Number(j.dayChangePerc)
      : prevClose > 0
      ? (change / prevClose) * 100
      : 0;
    const volume = Number.isFinite(Number(j?.volume)) ? Number(j.volume) : 0;

    let lastTime: string | undefined;
    if (typeof j?.lastTradeTime === 'number' && j.lastTradeTime > 0) {
      const ms = j.lastTradeTime > 1e12 ? j.lastTradeTime : j.lastTradeTime * 1000;
      lastTime = new Date(ms).toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour12: false,
      }) + ' IST';
    }

    return {
      price,
      open,
      high,
      low,
      prevClose,
      change,
      changePercent,
      volume,
      marketState: 'OPEN',
      lastTime,
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

interface GrowwChartSpec {
  range: 'daily' | 'weekly' | 'monthly' | '1y' | '5y' | 'all';
  query: string;
  isIntradayCumulativeVol: boolean;
  bucketSec?: number;
  monthlyCount?: number;
}

function resolveGrowwChartSpec(interval: string): GrowwChartSpec {
  const parsed = parseTimeframe(interval);
  if (!parsed) {
    return { range: '1y', query: 'intervalInDays=1&minimal=false', isIntradayCumulativeVol: false };
  }
  if (parsed.unit === 'M') {
    return {
      range: 'all',
      query: 'intervalInDays=30&minimal=false',
      isIntradayCumulativeVol: false,
      monthlyCount: parsed.amount,
    };
  }
  if (parsed.unit === 'W') {
    return {
      range: '5y',
      query: 'intervalInDays=7&minimal=false',
      isIntradayCumulativeVol: false,
      bucketSec: parsed.amount > 1 ? parsed.seconds : undefined,
    };
  }
  if (parsed.unit === 'D') {
    return {
      range: parsed.amount > 1 ? '5y' : '1y',
      query: 'intervalInDays=1&minimal=false',
      isIntradayCumulativeVol: false,
      bucketSec: parsed.amount > 1 ? parsed.seconds : undefined,
    };
  }
  if (parsed.seconds <= 180) {
    // 1s..3m -> 1m live intraday bars
    return {
      range: 'daily',
      query: 'intervalInMinutes=1&minimal=false',
      isIntradayCumulativeVol: true,
      bucketSec: parsed.seconds > 60 ? parsed.seconds : undefined,
    };
  }
  if (parsed.seconds <= 900) {
    // 4m..15m -> 5m bars over 1 week (~370 bars)
    return {
      range: 'weekly',
      query: 'intervalInMinutes=5&minimal=false',
      isIntradayCumulativeVol: true,
      bucketSec: parsed.seconds !== 300 ? parsed.seconds : undefined,
    };
  }
  // 20m..4h -> 30m bars over 1 month (~263 bars)
  return {
    range: 'monthly',
    query: 'intervalInMinutes=30&minimal=false',
    isIntradayCumulativeVol: true,
    bucketSec: parsed.seconds !== 1800 ? parsed.seconds : undefined,
  };
}

function istDayKey(unixSec: number): string {
  // Shift by +5h30m so UTC date reflects IST trading day
  const istMs = (unixSec + 19800) * 1000;
  const d = new Date(istMs);
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
}

function resampleIndiaCandles(candles: IndiaCandle[], bucketSec: number): IndiaCandle[] {
  const buckets = new Map<number, IndiaCandle>();
  for (const c of candles) {
    const bucket = Math.floor(c.time / bucketSec) * bucketSec;
    const existing = buckets.get(bucket);
    if (!existing) {
      buckets.set(bucket, { ...c, time: bucket });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

function resampleIndiaMonthly(candles: IndiaCandle[], monthsPerBucket: number): IndiaCandle[] {
  const step = Math.max(1, Math.floor(monthsPerBucket));
  const buckets = new Map<number, IndiaCandle>();
  for (const c of candles) {
    const dt = new Date(c.time * 1000);
    const bucketMonth = Math.floor(dt.getUTCMonth() / step) * step;
    const bucket = Math.floor(Date.UTC(dt.getUTCFullYear(), bucketMonth, 1) / 1000);
    const existing = buckets.get(bucket);
    if (!existing) {
      buckets.set(bucket, { ...c, time: bucket });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

/**
 * Fetches live zero-delay Indian NSE/BSE OHLCV candles + live real-time quote
 * from Groww's charting & live-price services (and NSE allIndices for NIFTY/BANKNIFTY).
 */
export async function fetchIndiaLiveCandles(
  target: ParsedIndiaTarget,
  interval: string,
  limit = 420
) {
  const spec = resolveGrowwChartSpec(interval);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);

  try {
    const chartUrl = `${GROWW_BASE}/charting_service/v2/chart/exchange/${target.exchange}/segment/CASH/${encodeURIComponent(
      target.growwSymbol
    )}/${spec.range}?${spec.query}`;

    const [chartRes, liveQuote] = await Promise.all([
      fetch(chartUrl, { headers: INDIA_HEADERS, signal: controller.signal, cache: 'no-store' }),
      fetchGrowwLiveEquityQuote(target).catch(() => null),
    ]);
    clearTimeout(timer);

    if (!chartRes.ok) return null;
    const json = (await chartRes.json()) as {
      candles?: Array<[number, number, number, number, number, number | null]>;
    };
    const raw = Array.isArray(json?.candles) ? json.candles : [];
    if (raw.length < 5) return null;

    // Sort chronologically & convert Groww cumulative intraday session volume into per-bar volume
    const sorted = [...raw].sort((a, b) => Number(a[0]) - Number(b[0]));
    const parsedCandles: IndiaCandle[] = [];
    let prevDay = '';
    let prevCumVol = 0;

    for (const row of sorted) {
      const rawTime = Number(row[0]);
      const time = rawTime > 1e12 ? Math.floor(rawTime / 1000) : Math.floor(rawTime);
      const open = Number(row[1]);
      const high = Number(row[2]);
      const low = Number(row[3]);
      const close = Number(row[4]);
      const rawVol = Number(row[5] ?? 0);

      if (
        !Number.isFinite(time) ||
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close) ||
        close <= 0
      ) {
        continue;
      }

      let vol = Number.isFinite(rawVol) && rawVol > 0 ? rawVol : 0;
      if (spec.isIntradayCumulativeVol && vol > 0) {
        const dayKey = istDayKey(time);
        if (dayKey === prevDay && vol >= prevCumVol) {
          const delta = vol - prevCumVol;
          prevCumVol = vol;
          vol = delta;
        } else {
          prevDay = dayKey;
          prevCumVol = vol;
        }
      }

      parsedCandles.push({ time, open, high, low, close, volume: Math.round(vol) });
    }

    if (parsedCandles.length < 5) return null;

    let candles = parsedCandles;
    if (spec.monthlyCount && spec.monthlyCount > 1) {
      candles = resampleIndiaMonthly(candles, spec.monthlyCount);
    } else if (spec.bucketSec) {
      candles = resampleIndiaCandles(candles, spec.bucketSec);
    }

    // Stitch live real-time quote price into latest candle so chart matches live LTP immediately
    if (liveQuote && Number.isFinite(liveQuote.price) && liveQuote.price > 0 && candles.length > 0) {
      const top = candles[candles.length - 1];
      top.close = liveQuote.price;
      top.high = Math.max(top.high, liveQuote.price);
      top.low = Math.min(top.low, liveQuote.price);
    }

    if (candles.length > limit) {
      candles = candles.slice(-limit);
    }

    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 2] ?? last;

    return {
      candles,
      source: 'nse' as const,
      meta: {
        price: liveQuote?.price ?? last.close,
        prevClose: liveQuote?.prevClose ?? prev.close,
        open: liveQuote?.open ?? last.open,
        high: liveQuote?.high ?? last.high,
        low: liveQuote?.low ?? last.low,
        volume: liveQuote?.volume ?? last.volume,
        exchangeName: target.exchange,
        marketState: liveQuote?.marketState ?? 'OPEN',
        lastTime: liveQuote?.lastTime,
      },
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}
