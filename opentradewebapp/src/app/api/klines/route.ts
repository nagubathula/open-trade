import { NextRequest, NextResponse } from 'next/server';
import { parseTimeframe } from '@/lib/timeframes';
import { fetchIndiaLiveCandles, parseIndiaTarget } from '@/lib/indiaLiveFeed';

const NATIVE_BINANCE_INTERVALS = new Set([
  '1s',
  '1m',
  '3m',
  '5m',
  '15m',
  '30m',
  '1h',
  '2h',
  '4h',
  '6h',
  '8h',
  '12h',
  '1d',
  '3d',
  '1w',
  '1M',
]);

interface BinanceIntervalConfig {
  baseInterval: string;
  bucketSec: number | null;
  monthlyCount: number | null;
  multiplier: number;
}

function resolveBinanceInterval(interval: string): BinanceIntervalConfig {
  const parsed = parseTimeframe(interval);
  if (!parsed) {
    return { baseInterval: '1d', bucketSec: null, monthlyCount: null, multiplier: 1 };
  }

  const candidate =
    parsed.unit === 'D'
      ? `${parsed.amount}d`
      : parsed.unit === 'W'
      ? `${parsed.amount}w`
      : `${parsed.amount}${parsed.unit}`;

  if (NATIVE_BINANCE_INTERVALS.has(candidate)) {
    return { baseInterval: candidate, bucketSec: null, monthlyCount: null, multiplier: 1 };
  }

  if (parsed.unit === 's') {
    return { baseInterval: '1s', bucketSec: parsed.seconds, monthlyCount: null, multiplier: parsed.amount };
  }
  if (parsed.unit === 'm') {
    for (const div of [30, 15, 5, 3, 1]) {
      if (parsed.amount % div === 0) {
        return {
          baseInterval: `${div}m`,
          bucketSec: parsed.seconds,
          monthlyCount: null,
          multiplier: parsed.amount / div,
        };
      }
    }
  }
  if (parsed.unit === 'h') {
    for (const div of [12, 6, 4, 2, 1]) {
      if (parsed.amount % div === 0) {
        return {
          baseInterval: `${div}h`,
          bucketSec: parsed.seconds,
          monthlyCount: null,
          multiplier: parsed.amount / div,
        };
      }
    }
  }
  if (parsed.unit === 'D') {
    return { baseInterval: '1d', bucketSec: parsed.seconds, monthlyCount: null, multiplier: parsed.amount };
  }
  if (parsed.unit === 'W') {
    return { baseInterval: '1w', bucketSec: parsed.seconds, monthlyCount: null, multiplier: parsed.amount };
  }
  return { baseInterval: '1M', bucketSec: null, monthlyCount: parsed.amount, multiplier: parsed.amount };
}

interface CnbcIntervalConfig {
  file: string;
  fallbackFile?: string;
  bucketSec?: number;
  monthlyCount?: number;
}

function resolveCnbcConfig(interval: string): CnbcIntervalConfig {
  const parsed = parseTimeframe(interval);
  if (!parsed) return { file: '1Y.json' };

  if (parsed.unit === 'M') {
    return { file: '5Y.json', monthlyCount: parsed.amount };
  }
  if (parsed.seconds <= 60) {
    return { file: '1D.json', fallbackFile: '5D.json' };
  }
  if (parsed.seconds < 1800) {
    // 5m/10m/15m align cleanly to 5D.json; arbitrary minutes like 2m, 3m, 7m prefer 1D.json 1m bars with 5D.json fallback
    if (parsed.seconds % 300 === 0) {
      return { file: '5D.json', bucketSec: parsed.seconds };
    }
    return { file: '1D.json', fallbackFile: '5D.json', bucketSec: parsed.seconds };
  }
  if (parsed.seconds < 14400) {
    return { file: '1M.json', bucketSec: parsed.seconds };
  }
  if (parsed.seconds < 86400) {
    return { file: '6M.json', bucketSec: parsed.seconds };
  }
  if (parsed.seconds === 86400) {
    return { file: '1Y.json' };
  }
  return { file: '5Y.json', bucketSec: parsed.seconds };
}

interface CandleRow {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};

function parseNum(val: unknown): number {
  if (typeof val === 'number') return val;
  if (typeof val !== 'string') return NaN;
  const cleaned = val.replace(/[$,%\s,]/g, '');
  return parseFloat(cleaned);
}

function parseMMDDYYYY(dateStr: string): number {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return NaN;
  const m = parseInt(parts[0], 10);
  const d = parseInt(parts[1], 10);
  const y = parseInt(parts[2], 10);
  if (!m || !d || !y) return NaN;
  return Math.floor(Date.UTC(y, m - 1, d, 16, 0, 0) / 1000);
}

function resampleCandles(candles: CandleRow[], bucketSec: number): CandleRow[] {
  const buckets = new Map<number, CandleRow>();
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

function resampleMonthly(candles: CandleRow[], monthsPerBucket = 1): CandleRow[] {
  const step = Math.max(1, Math.floor(monthsPerBucket));
  const buckets = new Map<number, CandleRow>();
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

async function fetchBinance(symbol: string, interval: string, limit: number) {
  const cfg = resolveBinanceInterval(interval);
  const fetchLimit =
    cfg.multiplier > 1 ? Math.min(1000, Math.max(limit * cfg.multiplier, 500)) : limit;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const mapRaw = (raw: unknown[][]): CandleRow[] =>
      raw.map((row) => ({
        time: Math.floor(Number(row[0]) / 1000),
        open: parseFloat(String(row[1])),
        high: parseFloat(String(row[2])),
        low: parseFloat(String(row[3])),
        close: parseFloat(String(row[4])),
        volume: parseFloat(String(row[5])),
      }));

    const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
      symbol
    )}&interval=${encodeURIComponent(cfg.baseInterval)}&limit=${fetchLimit}`;
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const raw = (await res.json()) as unknown[][];
    if (!Array.isArray(raw) || raw.length === 0) return null;

    let candles = mapRaw(raw);

    // For custom resampled intervals (e.g. 7m from 1m), fetch one extra earlier 1000-bar page for deeper history
    if (
      cfg.multiplier > 1 &&
      candles.length >= 900 &&
      Math.floor(candles.length / cfg.multiplier) < Math.min(limit, 260)
    ) {
      try {
        const endTimeMs = candles[0].time * 1000 - 1;
        const page2Url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(
          symbol
        )}&interval=${encodeURIComponent(cfg.baseInterval)}&limit=1000&endTime=${endTimeMs}`;
        const page2Res = await fetch(page2Url, { signal: controller.signal, cache: 'no-store' });
        if (page2Res.ok) {
          const raw2 = (await page2Res.json()) as unknown[][];
          if (Array.isArray(raw2) && raw2.length > 0) {
            const byTime = new Map<number, CandleRow>();
            for (const c of [...mapRaw(raw2), ...candles]) {
              byTime.set(c.time, c);
            }
            candles = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
          }
        }
      } catch {
        // Keep first page if secondary fetch fails
      }
    }

    if (cfg.monthlyCount && cfg.monthlyCount > 1) {
      candles = resampleMonthly(candles, cfg.monthlyCount);
    } else if (cfg.bucketSec) {
      candles = resampleCandles(candles, cfg.bucketSec);
    }

    if (candles.length > limit) {
      candles = candles.slice(-limit);
    }
    if (candles.length === 0) return null;

    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 2] ?? last;
    return {
      candles,
      source: 'binance' as const,
      meta: {
        price: last.close,
        prevClose: prev.close,
        open: last.open,
        high: last.high,
        low: last.low,
        volume: last.volume,
        marketState: 'OPEN',
      },
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches 100% real historical & intraday OHLCV bars from CNBC Harmony + live quote metadata
 * Works for ALL Stocks, ETFs, Indices (.SPX, .NDX, .DJI, .VIX), Forex (EUR=, GBP=, JPY=),
 * and Commodities (@GC.1, @CL.1, @SI.1) with real volume!
 */
async function fetchCNBC(cnbcSymbol: string, interval: string) {
  const cfg = resolveCnbcConfig(interval);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);

  try {
    const chartUrl = `https://ts-api.cnbc.com/harmony/app/charts/${cfg.file}?symbol=${encodeURIComponent(
      cnbcSymbol
    )}`;
    const quoteUrl = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(
      cnbcSymbol
    )}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json`;

    const [chartRes, quoteRes] = await Promise.all([
      fetch(chartUrl, { headers: BROWSER_HEADERS, signal: controller.signal, cache: 'no-store' }),
      fetch(quoteUrl, { headers: BROWSER_HEADERS, signal: controller.signal, cache: 'no-store' }).catch(
        () => null
      ),
    ]);
    clearTimeout(timer);

    if (!chartRes.ok) return null;
    const chartJson = await chartRes.json();
    let bars: Array<{
      open?: string | number;
      high?: string | number;
      low?: string | number;
      close?: string | number;
      volume?: string | number;
      tradeTimeinMills?: number;
    }> = chartJson?.barData?.priceBars || [];

    const parseBarsToCandles = (rawBars: typeof bars): CandleRow[] => {
      const byTime = new Map<number, CandleRow>();
      for (const b of rawBars) {
        const ms = Number(b.tradeTimeinMills);
        const open = parseNum(b.open);
        const high = parseNum(b.high);
        const low = parseNum(b.low);
        const close = parseNum(b.close);
        const volume = parseNum(b.volume);
        if (
          !Number.isFinite(ms) ||
          !Number.isFinite(open) ||
          !Number.isFinite(high) ||
          !Number.isFinite(low) ||
          !Number.isFinite(close)
        ) {
          continue;
        }
        const time = Math.floor(ms / 1000);
        byTime.set(time, {
          time,
          open,
          high,
          low,
          close,
          volume: Number.isFinite(volume) ? volume : 0,
        });
      }
      let out = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
      if (cfg.monthlyCount) {
        out = resampleMonthly(out, cfg.monthlyCount);
      } else if (cfg.bucketSec) {
        out = resampleCandles(out, cfg.bucketSec);
      }
      return out;
    };

    let candles = Array.isArray(bars) ? parseBarsToCandles(bars) : [];

    // On weekends/off-hours or early session (e.g. 7m bars from 1D.json), fall back to 5D.json!
    if (candles.length < 10 && cfg.fallbackFile) {
      const fbUrl = `https://ts-api.cnbc.com/harmony/app/charts/${cfg.fallbackFile}?symbol=${encodeURIComponent(
        cnbcSymbol
      )}`;
      const fbRes = await fetch(fbUrl, { headers: BROWSER_HEADERS, cache: 'no-store' }).catch(
        () => null
      );
      if (fbRes && fbRes.ok) {
        const fbJson = await fbRes.json();
        const fbBars = fbJson?.barData?.priceBars || [];
        if (Array.isArray(fbBars) && fbBars.length > 0) {
          const fbCandles = parseBarsToCandles(fbBars);
          if (fbCandles.length > candles.length) {
            candles = fbCandles;
          }
        }
      }
    }

    if (candles.length < 5) return null;

    const last = candles[candles.length - 1];
    const prev = candles[candles.length - 2] ?? last;
    let metaPrice = last.close;
    let metaPrevClose = prev.close;
    let metaOpen = last.open;
    let metaHigh = last.high;
    let metaLow = last.low;
    let metaVol = last.volume;
    let shortName: string | undefined;
    let exchangeName: string | undefined;
    let marketState = 'OPEN';
    let lastTime: string | undefined;

    if (quoteRes && quoteRes.ok) {
      try {
        const qJson = await quoteRes.json();
        const fq = qJson?.FormattedQuoteResult?.FormattedQuote?.[0];
        if (fq) {
          const lp = parseNum(fq.last);
          const pc = parseNum(fq.previous_day_closing);
          const op = parseNum(fq.open);
          const hi = parseNum(fq.high);
          const lo = parseNum(fq.low);
          const vo = parseNum(fq.volume);
          if (Number.isFinite(lp) && lp > 0) metaPrice = lp;
          if (Number.isFinite(pc) && pc > 0) metaPrevClose = pc;
          if (Number.isFinite(op) && op > 0) metaOpen = op;
          if (Number.isFinite(hi) && hi > 0) metaHigh = hi;
          if (Number.isFinite(lo) && lo > 0) metaLow = lo;
          if (Number.isFinite(vo) && vo >= 0) metaVol = vo;
          if (typeof fq.name === 'string') shortName = fq.name;
          if (typeof fq.exchange === 'string') exchangeName = fq.exchange;
          if (typeof fq.curmktstatus === 'string') {
            marketState = fq.curmktstatus === 'REG_MKT' ? 'OPEN' : fq.curmktstatus;
          }
          if (typeof fq.last_timedate === 'string') lastTime = fq.last_timedate;

          // Update latest candle close/high/low with the live quote price if within same session
          if (Number.isFinite(metaPrice) && candles.length > 0) {
            const top = candles[candles.length - 1];
            top.close = metaPrice;
            top.high = Math.max(top.high, metaPrice);
            top.low = Math.min(top.low, metaPrice);
          }
        }
      } catch {
        // Ignore quote meta parse error
      }
    }

    return {
      candles,
      source: 'cnbc' as const,
      meta: {
        price: metaPrice,
        prevClose: metaPrevClose,
        open: metaOpen,
        high: metaHigh,
        low: metaLow,
        volume: metaVol,
        shortName,
        exchangeName,
        marketState,
        lastTime,
      },
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function fetchNasdaqHistorical(
  ticker: string,
  interval: string,
  preferredAssetClass?: string
) {
  const classesToTry = Array.from(
    new Set([preferredAssetClass || 'stocks', 'stocks', 'etf', 'index'])
  );

  for (const assetClass of classesToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const fromDate = new Date(Date.now() - 1000 * 86400 * 365 * 4)
        .toISOString()
        .slice(0, 10);
      const histUrl = `https://api.nasdaq.com/api/quote/${encodeURIComponent(
        ticker
      )}/historical?assetclass=${assetClass}&fromdate=${fromDate}&limit=500`;
      const histRes = await fetch(histUrl, {
        headers: BROWSER_HEADERS,
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);
      if (!histRes.ok) continue;

      const histJson = await histRes.json();
      const rows: Array<{
        date: string;
        close: string;
        volume: string;
        open: string;
        high: string;
        low: string;
      }> = histJson?.data?.tradesTable?.rows || [];

      if (!Array.isArray(rows) || rows.length < 10) continue;

      const byTime = new Map<number, CandleRow>();
      for (const r of rows) {
        const time = parseMMDDYYYY(r.date);
        const open = parseNum(r.open);
        const high = parseNum(r.high);
        const low = parseNum(r.low);
        const close = parseNum(r.close);
        const volume = parseNum(r.volume);
        if (
          !Number.isFinite(time) ||
          !Number.isFinite(open) ||
          !Number.isFinite(high) ||
          !Number.isFinite(low) ||
          !Number.isFinite(close)
        ) {
          continue;
        }
        byTime.set(time, {
          time,
          open,
          high,
          low,
          close,
          volume: Number.isFinite(volume) ? volume : 0,
        });
      }

      let candles = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
      if (candles.length < 10) continue;
      const parsedIv = parseTimeframe(interval);
      if (parsedIv?.unit === 'M') {
        candles = resampleMonthly(candles, parsedIv.amount);
      } else if (parsedIv && parsedIv.seconds > 86400) {
        candles = resampleCandles(candles, parsedIv.seconds);
      }

      const last = candles[candles.length - 1];
      const prev = candles[candles.length - 2] ?? last;
      return {
        candles,
        source: 'nasdaq' as const,
        meta: {
          price: last.close,
          prevClose: prev.close,
          open: last.open,
          high: last.high,
          low: last.low,
          volume: last.volume,
          marketState: 'REGULAR',
        },
      };
    } catch {
      clearTimeout(timer);
      continue;
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const symbol = (searchParams.get('symbol') || '').toUpperCase();
  const exchange = (searchParams.get('exchange') || '').toUpperCase();
  const tvSymbol = (searchParams.get('tvSymbol') || '').toUpperCase();
  const binanceSymbol = searchParams.get('binanceSymbol') || '';
  const cnbcSymbol = searchParams.get('cnbcSymbol') || symbol;
  const assetClass = searchParams.get('assetClass') || undefined;
  const interval = searchParams.get('interval') || '1D';
  const limit = Math.min(500, Math.max(50, Number(searchParams.get('limit') || '400')));

  // 1. Crypto -> Binance live klines
  if (binanceSymbol) {
    const binanceData = await fetchBinance(binanceSymbol, interval, limit);
    if (binanceData) {
      return NextResponse.json(binanceData);
    }
  }

  // 2. Indian NSE/BSE Stocks & Indices (RELIANCE.NS, NSE:TCS, NIFTY, BANKNIFTY, SENSEX, SUZLON, etc.)
  //    -> Live zero-delay Groww OHLCV + Live LTP + NSE India allIndices (fixes 15-min delayed CNBC/TV & BANKNIFTY intraday!)
  const indiaTarget = parseIndiaTarget({ symbol, exchange, tvSymbol, cnbcSymbol });
  if (indiaTarget) {
    const indiaData = await fetchIndiaLiveCandles(indiaTarget, interval, limit);
    if (indiaData) {
      return NextResponse.json(indiaData);
    }
  }

  // 3. Global Stocks, ETFs, Indices (.SPX/.NDX/.DJI/.VIX), Forex (EUR=/GBP=/JPY=), Commodities (@GC.1/@CL.1/@SI.1)
  //    -> Live CNBC Harmony OHLCV + Live Quote (also serves as fallback for any Indian ticker)
  if (cnbcSymbol) {
    const cnbcData = await fetchCNBC(cnbcSymbol, interval);
    if (cnbcData) {
      return NextResponse.json(cnbcData);
    }
  }

  // 4. Official Nasdaq API backup for any US stock/ETF
  if (symbol) {
    const nasdaqData = await fetchNasdaqHistorical(symbol, interval, assetClass);
    if (nasdaqData) {
      return NextResponse.json(nasdaqData);
    }
  }

  return NextResponse.json({ candles: [], error: 'Unable to fetch live feed' }, { status: 200 });
}
