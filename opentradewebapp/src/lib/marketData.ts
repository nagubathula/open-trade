import { Candle, SymbolInfo, Timeframe } from '@/types/trading';
import { getSymbolInfo, SYMBOL_MAP, SYMBOLS } from './symbols';
import { BUILTIN_TIMEFRAME_SECONDS, getTimeframeSeconds } from './timeframes';

export { getTimeframeSeconds };

export const TIMEFRAME_SECONDS: Record<string, number> = BUILTIN_TIMEFRAME_SECONDS;

export const TIMEFRAME_LABELS: { value: Timeframe; label: string; group: string }[] = [
  { value: '1s', label: '1 second', group: 'Seconds (Pro)' },
  { value: '5s', label: '5 seconds', group: 'Seconds (Pro)' },
  { value: '15s', label: '15 seconds', group: 'Seconds (Pro)' },
  { value: '30s', label: '30 seconds', group: 'Seconds (Pro)' },
  { value: '1m', label: '1 minute', group: 'Minutes' },
  { value: '5m', label: '5 minutes', group: 'Minutes' },
  { value: '15m', label: '15 minutes', group: 'Minutes' },
  { value: '30m', label: '30 minutes', group: 'Minutes' },
  { value: '1h', label: '1 hour', group: 'Hours' },
  { value: '4h', label: '4 hours', group: 'Hours' },
  { value: '1D', label: '1 day', group: 'Days' },
  { value: '1W', label: '1 week', group: 'Weeks' },
  { value: '1M', label: '1 month', group: 'Months' },
];

// Deterministic PRNG (Mulberry32) so charts look realistic and consistent across reloads
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

/**
 * Generates realistic OHLCV candlestick history with multi-regime trends,
 * swing structure, mean reversion, and volatility clustering.
 */
export function generateCandles(
  symbol: string,
  timeframe: Timeframe,
  count = 420
): Candle[] {
  const info: SymbolInfo = getSymbolInfo(symbol);
  const stepSec = getTimeframeSeconds(timeframe);
  const nowSec = Math.floor(Date.now() / 1000);
  const alignedEnd = Math.floor(nowSec / stepSec) * stepSec;

  const seed = hashString(`${symbol}:${timeframe}:opentrade-v1`);
  const rand = mulberry32(seed);

  // Scale per-bar volatility based on timeframe relative to 1D
  const tfFactor = Math.sqrt(stepSec / 86400);
  const barVol = info.volatility * Math.max(0.18, Math.min(2.2, tfFactor));

  // Build normalized price path backward-anchored so the final close lands near info.basePrice
  const rawCloses: number[] = new Array(count);
  let price = info.basePrice * (0.72 + rand() * 0.22);

  // Regime drift + wave components for realistic market structure (trends + pullbacks)
  let regimeDrift = (rand() - 0.45) * barVol * 0.4;
  let regimeLen = 25 + Math.floor(rand() * 40);
  let regimeCounter = 0;
  let localVol = barVol;

  for (let i = 0; i < count; i++) {
    regimeCounter++;
    if (regimeCounter >= regimeLen) {
      regimeCounter = 0;
      regimeLen = 18 + Math.floor(rand() * 55);
      regimeDrift = (rand() - 0.46) * barVol * 0.45;
      localVol = barVol * (0.65 + rand() * 0.9);
    }

    // Box-Muller approximate normal
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

    const wave = Math.sin(i / 17) * barVol * 0.14 + Math.cos(i / 43) * barVol * 0.11;
    const pctChange = regimeDrift + wave + z * localVol * 0.65;
    price = Math.max(info.basePrice * 0.25, price * (1 + pctChange));
    rawCloses[i] = price;
  }

  // Smoothly scale path so last bar lands right on basePrice (±1.5%)
  const scaleFactor = info.basePrice / rawCloses[count - 1];

  const candles: Candle[] = [];
  for (let i = 0; i < count; i++) {
    const time = alignedEnd - (count - 1 - i) * stepSec;
    const close = roundTo(rawCloses[i] * scaleFactor, info.decimals);
    const open =
      i === 0
        ? roundTo(close * (1 + (rand() - 0.5) * barVol * 0.5), info.decimals)
        : candles[i - 1].close;

    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const bodySize = Math.abs(close - open);

    const upperWick = (bodySize * (0.2 + rand() * 1.1) + close * barVol * (0.12 + rand() * 0.35));
    const lowerWick = (bodySize * (0.2 + rand() * 1.1) + close * barVol * (0.12 + rand() * 0.35));

    const high = roundTo(bodyMax + upperWick, info.decimals);
    const low = roundTo(Math.max(info.basePrice * 0.1, bodyMin - lowerWick), info.decimals);

    // Volume correlates with candle range (realistic volatility-volume relationship)
    const rangeRatio = (high - low) / Math.max(close * barVol, 1e-9);
    const baseBarVol = info.avgVolume * Math.max(0.02, stepSec / 86400);
    const volume = Math.max(
      1,
      Math.round(baseBarVol * (0.45 + rand() * 0.9) * Math.min(3.5, 0.6 + rangeRatio * 0.55))
    );

    candles.push({ time, open, high, low, close, volume });
  }

  return candles;
}

/**
 * Converts standard OHLC candles to Heikin Ashi candles
 */
export function toHeikinAshi(candles: Candle[], decimals = 2): Candle[] {
  const result: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = roundTo((c.open + c.high + c.low + c.close) / 4, decimals);
    const haOpen =
      i === 0
        ? roundTo((c.open + c.close) / 2, decimals)
        : roundTo((result[i - 1].open + result[i - 1].close) / 2, decimals);
    const haHigh = roundTo(Math.max(c.high, haOpen, haClose), decimals);
    const haLow = roundTo(Math.min(c.low, haOpen, haClose), decimals);
    result.push({
      time: c.time,
      open: haOpen,
      high: haHigh,
      low: haLow,
      close: haClose,
      volume: c.volume,
    });
  }
  return result;
}

/**
 * Generates a realistic live price tick from the previous price
 */
export function generateNextTick(symbol: string, currentPrice: number): number {
  const info = getSymbolInfo(symbol);
  const tickVol = info.volatility * 0.045;
  const meanRevert = ((info.basePrice - currentPrice) / info.basePrice) * 0.002;
  const randomMove = (Math.random() - 0.498) * 2 * tickVol;
  const next = Math.max(info.basePrice * 0.5, currentPrice * (1 + randomMove + meanRevert));
  return roundTo(next, info.decimals);
}

export type LiveFeedSource = 'binance' | 'nse' | 'cnbc' | 'nasdaq' | 'unavailable';

export interface MarketCandlesResponse {
  candles: Candle[];
  source: LiveFeedSource;
  meta?: {
    price: number;
    prevClose: number;
    open: number;
    high: number;
    low: number;
    volume: number;
    shortName?: string;
    exchangeName?: string;
    marketState?: string;
    lastTime?: string;
  };
}

// Client-side cache of genuine live candles per symbol:timeframe (never synthetic data)
const liveCandleCache = new Map<string, MarketCandlesResponse>();

export function getCachedCandles(
  symbol: string,
  timeframe: Timeframe
): MarketCandlesResponse | null {
  return liveCandleCache.get(`${symbol}:${timeframe}`) ?? null;
}

/**
 * Converts standard OHLC candles to ATR-sized Renko Bricks (TradingView Plus/Premium Chart Style)
 */
export function toRenko(candles: Candle[], decimals = 2): Candle[] {
  if (candles.length < 15) return candles;
  // Compute adaptive brick size from 14-period average true range
  let trSum = 0;
  for (let i = 1; i < Math.min(candles.length, 60); i++) {
    const c = candles[i];
    const p = candles[i - 1];
    trSum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  }
  const brickSize = Math.max(Math.pow(10, -decimals) * 2, (trSum / Math.min(candles.length - 1, 59)) * 0.85);

  const bricks: Candle[] = [];
  let lastBrickClose = candles[0].close;
  let lastTime = candles[0].time;

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const diff = c.close - lastBrickClose;
    const count = Math.floor(Math.abs(diff) / brickSize);
    if (count >= 1) {
      const dir = diff > 0 ? 1 : -1;
      for (let k = 0; k < Math.min(count, 8); k++) {
        const open = roundTo(lastBrickClose, decimals);
        const close = roundTo(lastBrickClose + dir * brickSize, decimals);
        const t = c.time > lastTime ? c.time : lastTime + 1;
        lastTime = t;
        bricks.push({
          time: t,
          open,
          high: Math.max(open, close),
          low: Math.min(open, close),
          close,
          volume: Math.round(c.volume / count),
        });
        lastBrickClose = close;
      }
    }
  }
  return bricks.length >= 5 ? bricks : candles;
}

function calcAdaptiveAtr(candles: Candle[], decimals = 2): number {
  let trSum = 0;
  const n = Math.min(candles.length - 1, 59);
  for (let i = 1; i <= n; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    trSum += Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
  }
  return Math.max(Math.pow(10, -decimals) * 2, trSum / Math.max(1, n));
}

/**
 * 3-Line Break Chart (TradingView Classic)
 * New bullish line forms on close > prior high; reversal down only when close < lowest low of last N lines.
 */
export function toLineBreak(candles: Candle[], decimals = 2, lookback = 3): Candle[] {
  if (candles.length < 10) return candles;
  const lines: Candle[] = [];
  let lastTime = candles[0].time;

  const first = candles[0];
  lines.push({
    time: first.time,
    open: roundTo(first.open, decimals),
    high: roundTo(Math.max(first.open, first.close), decimals),
    low: roundTo(Math.min(first.open, first.close), decimals),
    close: roundTo(first.close, decimals),
    volume: first.volume,
  });

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = lines[lines.length - 1];
    const isPrevUp = prev.close >= prev.open;
    const recent = lines.slice(-lookback);
    const highestHigh = Math.max(...recent.map((l) => Math.max(l.open, l.close)));
    const lowestLow = Math.min(...recent.map((l) => Math.min(l.open, l.close)));

    if (isPrevUp) {
      if (c.close > prev.close) {
        const t = c.time > lastTime ? c.time : lastTime + 1;
        lastTime = t;
        const o = prev.close;
        const cl = roundTo(c.close, decimals);
        lines.push({ time: t, open: o, high: cl, low: o, close: cl, volume: c.volume });
      } else if (c.close < lowestLow) {
        const t = c.time > lastTime ? c.time : lastTime + 1;
        lastTime = t;
        const o = prev.open;
        const cl = roundTo(c.close, decimals);
        lines.push({ time: t, open: o, high: o, low: cl, close: cl, volume: c.volume });
      }
    } else {
      if (c.close < prev.close) {
        const t = c.time > lastTime ? c.time : lastTime + 1;
        lastTime = t;
        const o = prev.close;
        const cl = roundTo(c.close, decimals);
        lines.push({ time: t, open: o, high: o, low: cl, close: cl, volume: c.volume });
      } else if (c.close > highestHigh) {
        const t = c.time > lastTime ? c.time : lastTime + 1;
        lastTime = t;
        const o = prev.open;
        const cl = roundTo(c.close, decimals);
        lines.push({ time: t, open: o, high: cl, low: o, close: cl, volume: c.volume });
      }
    }
  }

  return lines.length >= 5 ? lines : candles;
}

export interface KagiSegment extends Candle {
  dir: 1 | -1;
  yang: boolean; // true = thick bullish Yang line, false = thin bearish Yin line
  inflectionPrice: number | null; // price where Yang/Yin flips within this vertical stroke
}

/**
 * Kagi Chart (TradingView Classic)
 * ATR-based reversal threshold; thick Yang when breaking prior shoulder, thin Yin when breaking prior waist.
 */
export function toKagi(candles: Candle[], decimals = 2): KagiSegment[] {
  if (candles.length < 10) {
    return candles.map((c) => ({
      ...c,
      dir: c.close >= c.open ? 1 : -1,
      yang: c.close >= c.open,
      inflectionPrice: null,
    }));
  }
  const rev = calcAdaptiveAtr(candles, decimals) * 1.15;
  const segs: KagiSegment[] = [];

  let startPrice = candles[0].close;
  let endPrice = candles[0].close;
  let dir: 1 | -1 = candles[1].close >= candles[0].close ? 1 : -1;
  let yang = dir === 1;
  let prevShoulder = startPrice;
  let prevWaist = startPrice;
  let lastTime = candles[0].time;
  let volAccum = candles[0].volume;

  const pushSeg = (time: number, o: number, cl: number, d: 1 | -1, y: boolean, inf: number | null) => {
    const t = time > lastTime ? time : lastTime + 1;
    lastTime = t;
    segs.push({
      time: t,
      open: roundTo(o, decimals),
      close: roundTo(cl, decimals),
      high: roundTo(Math.max(o, cl), decimals),
      low: roundTo(Math.min(o, cl), decimals),
      volume: volAccum,
      dir: d,
      yang: y,
      inflectionPrice: inf !== null ? roundTo(inf, decimals) : null,
    });
    volAccum = 0;
  };

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    volAccum += c.volume;
    if (dir === 1) {
      if (c.close >= endPrice) {
        endPrice = c.close;
      } else if (endPrice - c.close >= rev) {
        const crossedShoulder = !yang && endPrice > prevShoulder;
        const nextYang = crossedShoulder ? true : yang;
        pushSeg(c.time, startPrice, endPrice, 1, nextYang, crossedShoulder ? prevShoulder : null);
        prevShoulder = endPrice;
        yang = nextYang;
        startPrice = endPrice;
        endPrice = c.close;
        dir = -1;
      }
    } else {
      if (c.close <= endPrice) {
        endPrice = c.close;
      } else if (c.close - endPrice >= rev) {
        const crossedWaist = yang && endPrice < prevWaist;
        const nextYang = crossedWaist ? false : yang;
        pushSeg(c.time, startPrice, endPrice, -1, nextYang, crossedWaist ? prevWaist : null);
        prevWaist = endPrice;
        yang = nextYang;
        startPrice = endPrice;
        endPrice = c.close;
        dir = 1;
      }
    }
  }
  pushSeg(candles[candles.length - 1].time, startPrice, endPrice, dir, yang, null);
  return segs.length >= 4
    ? segs
    : candles.map((c) => ({
        ...c,
        dir: c.close >= c.open ? 1 : -1,
        yang: c.close >= c.open,
        inflectionPrice: null,
      }));
}

export interface PnFColumn extends Candle {
  dir: 'X' | 'O';
  boxSize: number;
  boxes: number;
}

/**
 * Point & Figure (TradingView Classic)
 * ATR box size with 3-box reversal producing alternating X (rising) and O (falling) columns.
 */
export function toPointAndFigure(
  candles: Candle[],
  decimals = 2,
  reversalBoxes = 3
): PnFColumn[] {
  const boxSize = Math.max(Math.pow(10, -decimals) * 2, calcAdaptiveAtr(candles, decimals) * 0.55);
  if (candles.length < 10) {
    return candles.map((c) => ({
      ...c,
      dir: c.close >= c.open ? 'X' : 'O',
      boxSize,
      boxes: 2,
    }));
  }

  const snap = (p: number) => Math.round(p / boxSize) * boxSize;
  const cols: PnFColumn[] = [];
  let dir: 'X' | 'O' = candles[1].close >= candles[0].close ? 'X' : 'O';
  let colStart = snap(candles[0].close);
  let colEnd = colStart;
  let lastTime = candles[0].time;
  let volAcc = candles[0].volume;

  const commit = (time: number, d: 'X' | 'O', startP: number, endP: number) => {
    const t = time > lastTime ? time : lastTime + 1;
    lastTime = t;
    const boxes = Math.max(1, Math.round(Math.abs(endP - startP) / boxSize));
    cols.push({
      time: t,
      open: roundTo(startP, decimals),
      close: roundTo(endP, decimals),
      high: roundTo(Math.max(startP, endP), decimals),
      low: roundTo(Math.min(startP, endP), decimals),
      volume: volAcc,
      dir: d,
      boxSize,
      boxes,
    });
    volAcc = 0;
  };

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    volAcc += c.volume;
    if (dir === 'X') {
      const highBox = Math.floor(c.high / boxSize) * boxSize;
      const lowBox = Math.ceil(c.low / boxSize) * boxSize;
      if (highBox > colEnd) {
        colEnd = highBox;
      } else if (colEnd - lowBox >= boxSize * reversalBoxes) {
        commit(c.time, 'X', colStart, colEnd);
        dir = 'O';
        colStart = colEnd - boxSize;
        colEnd = Math.min(colStart, lowBox);
      }
    } else {
      const lowBox = Math.ceil(c.low / boxSize) * boxSize;
      const highBox = Math.floor(c.high / boxSize) * boxSize;
      if (lowBox < colEnd) {
        colEnd = lowBox;
      } else if (highBox - colEnd >= boxSize * reversalBoxes) {
        commit(c.time, 'O', colStart, colEnd);
        dir = 'X';
        colStart = colEnd + boxSize;
        colEnd = Math.max(colStart, highBox);
      }
    }
  }
  commit(candles[candles.length - 1].time, dir, colStart, colEnd);

  return cols.length >= 4
    ? cols
    : candles.map((c) => ({
        ...c,
        dir: c.close >= c.open ? 'X' : 'O',
        boxSize,
        boxes: Math.max(1, Math.round(Math.abs(c.high - c.low) / boxSize)),
      }));
}

/**
 * Range Bars (TradingView Classic)
 * Each bar closes once its High - Low reaches an ATR-derived fixed range size.
 */
export function toRangeBars(candles: Candle[], decimals = 2): Candle[] {
  if (candles.length < 12) return candles;
  const rangeSize = calcAdaptiveAtr(candles, decimals) * 0.9;
  const bars: Candle[] = [];
  let curOpen = candles[0].open;
  let curHigh = candles[0].high;
  let curLow = candles[0].low;
  let curVol = candles[0].volume;
  let lastTime = candles[0].time;

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    curHigh = Math.max(curHigh, c.high);
    curLow = Math.min(curLow, c.low);
    curVol += c.volume;

    if (curHigh - curLow >= rangeSize) {
      const isUp = c.close >= curOpen;
      const cl = isUp ? curLow + rangeSize : curHigh - rangeSize;
      const t = c.time > lastTime ? c.time : lastTime + 1;
      lastTime = t;
      bars.push({
        time: t,
        open: roundTo(curOpen, decimals),
        high: roundTo(Math.max(curOpen, cl, curLow + rangeSize), decimals),
        low: roundTo(Math.min(curOpen, cl, curHigh - rangeSize), decimals),
        close: roundTo(cl, decimals),
        volume: curVol,
      });
      curOpen = cl;
      curHigh = Math.max(cl, c.close);
      curLow = Math.min(cl, c.close);
      curVol = 0;
    }
  }

  return bars.length >= 5 ? bars : candles;
}

/**
 * Parses a TradingView Premium Spread Formula like "BTCUSD/ETHUSD", "AAPL/SPY", "XAUUSD/XAGUSD", "NVDA-AMD"
 */
export function parseSpreadFormula(
  symbol: string
): { left: string; right: string; op: '/' | '-' } | null {
  const clean = symbol.trim().toUpperCase();
  const slashIdx = clean.indexOf('/');
  if (slashIdx > 0 && slashIdx < clean.length - 1) {
    return {
      left: clean.slice(0, slashIdx).trim(),
      right: clean.slice(slashIdx + 1).trim(),
      op: '/',
    };
  }
  return null;
}

/**
 * Fetches 100% REAL live OHLCV candles from our Next.js API proxy:
 * - Supports TradingView Premium Spread Formula charts (e.g. BTCUSD/ETHUSD, AAPL/SPY, XAUUSD/XAGUSD)
 * - Supports Second-based timeframes (1s, 5s, 15s, 30s) via Binance 1s klines
 * - Binance for ALL crypto pairs
 * - CNBC Harmony + Live Quote for ALL stocks, ETFs, indices, forex, and commodities
 * - Official Nasdaq API backup for US stocks/ETFs
 */
export async function fetchMarketCandles(
  symbol: string,
  timeframe: Timeframe,
  count = 420
): Promise<MarketCandlesResponse> {
  // Handle TradingView Premium Spread / Ratio Formulas (e.g., BTCUSD/ETHUSD, AAPL/SPY)
  const spread = parseSpreadFormula(symbol);
  if (spread) {
    const [leftRes, rightRes] = await Promise.all([
      fetchMarketCandles(spread.left, timeframe, count),
      fetchMarketCandles(spread.right, timeframe, count),
    ]);
    if (leftRes.candles.length >= 5 && rightRes.candles.length >= 5) {
      const rightMap = new Map(rightRes.candles.map((c) => [c.time, c]));
      const ratioCandles: Candle[] = [];
      let lastRight = rightRes.candles[0];
      for (const lc of leftRes.candles) {
        const rc = rightMap.get(lc.time) ?? lastRight;
        lastRight = rc;
        if (rc.close <= 0) continue;
        const o = lc.open / rc.open;
        const c = lc.close / rc.close;
        const h = Math.max(o, c, lc.high / Math.max(1e-9, rc.low));
        const l = Math.min(o, c, lc.low / Math.max(1e-9, rc.high));
        ratioCandles.push({
          time: lc.time,
          open: Number(o.toFixed(5)),
          high: Number(h.toFixed(5)),
          low: Number(l.toFixed(5)),
          close: Number(c.toFixed(5)),
          volume: Math.round((lc.volume + rc.volume) / 2),
        });
      }
      if (ratioCandles.length >= 5) {
        const last = ratioCandles[ratioCandles.length - 1];
        const prev = ratioCandles[ratioCandles.length - 2] ?? last;
        const payload: MarketCandlesResponse = {
          candles: ratioCandles,
          source: leftRes.source,
          meta: {
            price: last.close,
            prevClose: prev.close,
            open: last.open,
            high: last.high,
            low: last.low,
            volume: last.volume,
            shortName: `Spread ${spread.left} / ${spread.right}`,
            exchangeName: 'SPREAD',
            marketState: 'OPEN',
          },
        };
        liveCandleCache.set(`${symbol}:${timeframe}`, payload);
        return payload;
      }
    }
    return { candles: [], source: 'unavailable' };
  }

  const info = getSymbolInfo(symbol);
  const cnbcSym = info.cnbcSymbol || info.symbol;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const params = new URLSearchParams({
      symbol: info.symbol,
      cnbcSymbol: cnbcSym,
      exchange: info.exchange,
      interval: timeframe,
      limit: String(count),
    });
    if (info.tvSymbol) {
      params.set('tvSymbol', info.tvSymbol);
    }
    if (info.binanceSymbol) {
      params.set('binanceSymbol', info.binanceSymbol);
    }
    if (info.nasdaqAssetClass) {
      params.set('assetClass', info.nasdaqAssetClass);
    }

    const res = await fetch(`/api/klines?${params.toString()}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeout);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.candles) && data.candles.length >= 5) {
        const src: LiveFeedSource =
          data.source === 'binance'
            ? 'binance'
            : data.source === 'nse'
            ? 'nse'
            : data.source === 'cnbc'
            ? 'cnbc'
            : 'nasdaq';
        const payload: MarketCandlesResponse = {
          candles: data.candles,
          source: src,
          meta: data.meta,
        };
        liveCandleCache.set(`${symbol}:${timeframe}`, payload);
        return payload;
      }
    }
  } catch {
    // Return cached real candles if temporarily offline
  }

  const cached = liveCandleCache.get(`${symbol}:${timeframe}`);
  if (cached) return cached;
  return { candles: [], source: 'unavailable' };
}

export interface LiveBatchQuote {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePercent: number;
  volume: number;
  source: 'binance' | 'nse' | 'tradingview' | 'nasdaq';
  marketState?: string;
}

/**
 * Batch fetches live quotes for ALL stocks, indices, forex, commodities, and crypto.
 */
export async function fetchLiveQuotesBatch(
  symbols: string[]
): Promise<Record<string, LiveBatchQuote>> {
  if (symbols.length === 0) return {};
  try {
    const items = symbols.map((sym) => {
      const info = getSymbolInfo(sym);
      return {
        symbol: sym,
        exchange: info.exchange,
        binanceSymbol: info.binanceSymbol,
        tvSymbol: info.tvSymbol,
        yahooSymbol: info.yahooSymbol || sym,
      };
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) return {};
    const json = await res.json();
    return (json?.quotes as Record<string, LiveBatchQuote>) || {};
  } catch {
    return {};
  }
}
