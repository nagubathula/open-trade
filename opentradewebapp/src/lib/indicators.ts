import { BacktestResult, BacktestTrade, Candle } from '@/types/trading';
import { executePineScript } from './pinescript';

export interface TimeValuePoint {
  time: number;
  value: number;
}

export function calcSMA(candles: Candle[], period: number): TimeValuePoint[] {
  const res: TimeValuePoint[] = [];
  if (period <= 0 || candles.length < period) return res;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      res.push({ time: candles[i].time, value: sum / period });
    }
  }
  return res;
}

export function calcEMA(candles: Candle[], period: number): TimeValuePoint[] {
  const res: TimeValuePoint[] = [];
  if (period <= 0 || candles.length < period) return res;
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < period; i++) ema += candles[i].close;
  ema /= period;
  res.push({ time: candles[period - 1].time, value: ema });
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    res.push({ time: candles[i].time, value: ema });
  }
  return res;
}

export function calcBollingerBands(
  candles: Candle[],
  period = 20,
  mult = 2
): {
  upper: TimeValuePoint[];
  middle: TimeValuePoint[];
  lower: TimeValuePoint[];
} {
  const upper: TimeValuePoint[] = [];
  const middle: TimeValuePoint[] = [];
  const lower: TimeValuePoint[] = [];
  if (candles.length < period) return { upper, middle, lower };

  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += candles[j].close;
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = candles[j].close - mean;
      sq += diff * diff;
    }
    const std = Math.sqrt(sq / period);
    const t = candles[i].time;
    middle.push({ time: t, value: mean });
    upper.push({ time: t, value: mean + mult * std });
    lower.push({ time: t, value: mean - mult * std });
  }
  return { upper, middle, lower };
}

export function calcVWAP(candles: Candle[]): TimeValuePoint[] {
  const res: TimeValuePoint[] = [];
  let cumPV = 0;
  let cumV = 0;
  let lastDay = -1;
  for (const c of candles) {
    const day = Math.floor(c.time / 86400);
    if (day !== lastDay && candles.length > 50 && candles[1].time - candles[0].time < 86400) {
      cumPV = 0;
      cumV = 0;
      lastDay = day;
    }
    const typical = (c.high + c.low + c.close) / 3;
    cumPV += typical * c.volume;
    cumV += c.volume;
    res.push({ time: c.time, value: cumV > 0 ? cumPV / cumV : typical });
  }
  return res;
}

export function calcATR(candles: Candle[], period = 14): TimeValuePoint[] {
  const res: TimeValuePoint[] = [];
  if (candles.length < period + 1) return res;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prev.close),
      Math.abs(c.low - prev.close)
    );
    trs.push(tr);
  }
  let atr = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  res.push({ time: candles[period].time, value: atr });
  for (let i = period; i < trs.length; i++) {
    atr = (atr * (period - 1) + trs[i]) / period;
    res.push({ time: candles[i + 1].time, value: atr });
  }
  return res;
}

export function calcSuperTrend(
  candles: Candle[],
  period = 10,
  multiplier = 3
): { time: number; value: number; trend: 1 | -1 }[] {
  const atrPoints = calcATR(candles, period);
  const atrMap = new Map(atrPoints.map((p) => [p.time, p.value]));
  const res: { time: number; value: number; trend: 1 | -1 }[] = [];

  let finalUpper = 0;
  let finalLower = 0;
  let trend: 1 | -1 = 1;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const atr = atrMap.get(c.time);
    if (atr === undefined) continue;

    const hl2 = (c.high + c.low) / 2;
    const basicUpper = hl2 + multiplier * atr;
    const basicLower = hl2 - multiplier * atr;

    if (res.length === 0) {
      finalUpper = basicUpper;
      finalLower = basicLower;
      trend = c.close >= hl2 ? 1 : -1;
    } else {
      const prevClose = candles[i - 1].close;
      finalUpper =
        basicUpper < finalUpper || prevClose > finalUpper ? basicUpper : finalUpper;
      finalLower =
        basicLower > finalLower || prevClose < finalLower ? basicLower : finalLower;

      if (trend === 1 && c.close < finalLower) {
        trend = -1;
      } else if (trend === -1 && c.close > finalUpper) {
        trend = 1;
      }
    }

    res.push({
      time: c.time,
      value: trend === 1 ? finalLower : finalUpper,
      trend,
    });
  }
  return res;
}

export function calcRSI(candles: Candle[], period = 14): TimeValuePoint[] {
  const res: TimeValuePoint[] = [];
  if (candles.length <= period) return res;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  const rs0 = avgLoss === 0 ? 100 : avgGain / avgLoss;
  res.push({
    time: candles[period].time,
    value: avgLoss === 0 ? 100 : 100 - 100 / (1 + rs0),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    res.push({ time: candles[i].time, value: rsi });
  }
  return res;
}

export function calcMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signal = 9
): {
  macd: TimeValuePoint[];
  signal: TimeValuePoint[];
  histogram: { time: number; value: number; color: string }[];
} {
  const fastEma = calcEMA(candles, fast);
  const slowEma = calcEMA(candles, slow);
  const fastMap = new Map(fastEma.map((p) => [p.time, p.value]));

  const macdLine: TimeValuePoint[] = [];
  for (const s of slowEma) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macdLine.push({ time: s.time, value: f - s.value });
    }
  }

  const signalLine: TimeValuePoint[] = [];
  const histogram: { time: number; value: number; color: string }[] = [];
  if (macdLine.length >= signal) {
    const k = 2 / (signal + 1);
    let sig = 0;
    for (let i = 0; i < signal; i++) sig += macdLine[i].value;
    sig /= signal;
    signalLine.push({ time: macdLine[signal - 1].time, value: sig });
    const h0 = macdLine[signal - 1].value - sig;
    histogram.push({
      time: macdLine[signal - 1].time,
      value: h0,
      color: h0 >= 0 ? 'rgba(8, 153, 129, 0.7)' : 'rgba(242, 54, 69, 0.7)',
    });

    for (let i = signal; i < macdLine.length; i++) {
      sig = macdLine[i].value * k + sig * (1 - k);
      signalLine.push({ time: macdLine[i].time, value: sig });
      const h = macdLine[i].value - sig;
      const prevH = histogram[histogram.length - 1].value;
      const color =
        h >= 0
          ? h >= prevH
            ? '#26A69A'
            : '#B2DFDB'
          : h <= prevH
          ? '#FF5252'
          : '#FFCDD2';
      histogram.push({ time: macdLine[i].time, value: h, color });
    }
  }

  return { macd: macdLine, signal: signalLine, histogram };
}

export function calcStochastic(
  candles: Candle[],
  kPeriod = 14,
  dPeriod = 3
): { k: TimeValuePoint[]; d: TimeValuePoint[] } {
  const kLine: TimeValuePoint[] = [];
  for (let i = kPeriod - 1; i < candles.length; i++) {
    let highest = -Infinity;
    let lowest = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (candles[j].high > highest) highest = candles[j].high;
      if (candles[j].low < lowest) lowest = candles[j].low;
    }
    const val = highest === lowest ? 50 : ((candles[i].close - lowest) / (highest - lowest)) * 100;
    kLine.push({ time: candles[i].time, value: val });
  }

  const dLine: TimeValuePoint[] = [];
  for (let i = dPeriod - 1; i < kLine.length; i++) {
    let sum = 0;
    for (let j = i - dPeriod + 1; j <= i; j++) sum += kLine[j].value;
    dLine.push({ time: kLine[i].time, value: sum / dPeriod });
  }
  return { k: kLine, d: dLine };
}

/** Ichimoku Cloud (Tenkan-sen, Kijun-sen, Senkou Span A, Senkou Span B) */
export function calcIchimoku(
  candles: Candle[],
  tenkanP = 9,
  kijunP = 26,
  senkouBP = 52
): {
  tenkan: TimeValuePoint[];
  kijun: TimeValuePoint[];
  spanA: TimeValuePoint[];
  spanB: TimeValuePoint[];
} {
  const donchianMid = (idx: number, period: number) => {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = idx - period + 1; j <= idx; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    return (hi + lo) / 2;
  };

  const tenkan: TimeValuePoint[] = [];
  const kijun: TimeValuePoint[] = [];
  const spanA: TimeValuePoint[] = [];
  const spanB: TimeValuePoint[] = [];

  for (let i = 0; i < candles.length; i++) {
    const t = candles[i].time;
    const tv = i >= tenkanP - 1 ? donchianMid(i, tenkanP) : null;
    const kv = i >= kijunP - 1 ? donchianMid(i, kijunP) : null;
    if (tv !== null) tenkan.push({ time: t, value: tv });
    if (kv !== null) kijun.push({ time: t, value: kv });
    if (tv !== null && kv !== null) {
      spanA.push({ time: t, value: (tv + kv) / 2 });
    }
    if (i >= senkouBP - 1) {
      spanB.push({ time: t, value: donchianMid(i, senkouBP) });
    }
  }
  return { tenkan, kijun, spanA, spanB };
}

/** Parabolic SAR (PSAR) */
export function calcPSAR(
  candles: Candle[],
  step = 0.02,
  maxStep = 0.2
): { time: number; value: number; bull: boolean }[] {
  if (candles.length < 3) return [];
  const res: { time: number; value: number; bull: boolean }[] = [];
  let bull = candles[1].close >= candles[0].close;
  let af = step;
  let ep = bull ? candles[0].high : candles[0].low;
  let sar = bull ? candles[0].low : candles[0].high;

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    sar = sar + af * (ep - sar);
    if (bull) {
      sar = Math.min(sar, candles[i - 1].low, i > 1 ? candles[i - 2].low : candles[i - 1].low);
      if (c.low < sar) {
        bull = false;
        sar = ep;
        ep = c.low;
        af = step;
      } else if (c.high > ep) {
        ep = c.high;
        af = Math.min(maxStep, af + step);
      }
    } else {
      sar = Math.max(sar, candles[i - 1].high, i > 1 ? candles[i - 2].high : candles[i - 1].high);
      if (c.high > sar) {
        bull = true;
        sar = ep;
        ep = c.high;
        af = step;
      } else if (c.low < ep) {
        ep = c.low;
        af = Math.min(maxStep, af + step);
      }
    }
    res.push({ time: c.time, value: sar, bull });
  }
  return res;
}

/** Donchian Channels */
export function calcDonchian(
  candles: Candle[],
  period = 20
): { upper: TimeValuePoint[]; middle: TimeValuePoint[]; lower: TimeValuePoint[] } {
  const upper: TimeValuePoint[] = [];
  const middle: TimeValuePoint[] = [];
  const lower: TimeValuePoint[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    const t = candles[i].time;
    upper.push({ time: t, value: hi });
    lower.push({ time: t, value: lo });
    middle.push({ time: t, value: (hi + lo) / 2 });
  }
  return { upper, middle, lower };
}

/** Keltner Channels */
export function calcKeltner(
  candles: Candle[],
  period = 20,
  mult = 2
): { upper: TimeValuePoint[]; middle: TimeValuePoint[]; lower: TimeValuePoint[] } {
  const ema = calcEMA(candles, period);
  const atr = calcATR(candles, Math.min(period, 14));
  const atrMap = new Map(atr.map((p) => [p.time, p.value]));
  const upper: TimeValuePoint[] = [];
  const middle: TimeValuePoint[] = [];
  const lower: TimeValuePoint[] = [];
  for (const e of ema) {
    const a = atrMap.get(e.time);
    if (a !== undefined) {
      middle.push({ time: e.time, value: e.value });
      upper.push({ time: e.time, value: e.value + mult * a });
      lower.push({ time: e.time, value: e.value - mult * a });
    }
  }
  return { upper, middle, lower };
}

/** Standard Pivot Points (PP, R1, R2, R3, S1, S2, S3) from prior period range */
export function calcPivotPoints(candles: Candle[]): {
  pp: number;
  r1: number;
  r2: number;
  r3: number;
  s1: number;
  s2: number;
  s3: number;
} | null {
  if (candles.length < 25) return null;
  const slice = candles.slice(-30, -1);
  let hi = -Infinity;
  let lo = Infinity;
  for (const c of slice) {
    if (c.high > hi) hi = c.high;
    if (c.low < lo) lo = c.low;
  }
  const close = slice[slice.length - 1].close;
  const pp = (hi + lo + close) / 3;
  return {
    pp,
    r1: 2 * pp - lo,
    r2: pp + (hi - lo),
    r3: hi + 2 * (pp - lo),
    s1: 2 * pp - hi,
    s2: pp - (hi - lo),
    s3: lo - 2 * (hi - pp),
  };
}

/** Volume Profile Visible Range (VPVR) histogram buckets + Point of Control (POC) */
export function calcVolumeProfile(
  candles: Candle[],
  rows = 24
): {
  buckets: { priceLow: number; priceHigh: number; priceMid: number; upVol: number; downVol: number; total: number }[];
  pocPrice: number;
  maxVol: number;
} {
  if (candles.length === 0) return { buckets: [], pocPrice: 0, maxVol: 0 };
  let minP = Infinity;
  let maxP = -Infinity;
  for (const c of candles) {
    if (c.low < minP) minP = c.low;
    if (c.high > maxP) maxP = c.high;
  }
  const span = Math.max(1e-9, maxP - minP);
  const step = span / rows;
  const buckets = Array.from({ length: rows }, (_, i) => ({
    priceLow: minP + i * step,
    priceHigh: minP + (i + 1) * step,
    priceMid: minP + (i + 0.5) * step,
    upVol: 0,
    downVol: 0,
    total: 0,
  }));

  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    const idx = Math.max(0, Math.min(rows - 1, Math.floor((typical - minP) / step)));
    const vol = Math.max(1, c.volume);
    if (c.close >= c.open) buckets[idx].upVol += vol;
    else buckets[idx].downVol += vol;
    buckets[idx].total += vol;
  }

  let maxVol = 0;
  let pocPrice = minP + span / 2;
  for (const b of buckets) {
    if (b.total > maxVol) {
      maxVol = b.total;
      pocPrice = b.priceMid;
    }
  }
  return { buckets, pocPrice, maxVol };
}

/** Average Directional Index (ADX, +DI, -DI) */
export function calcADX(
  candles: Candle[],
  period = 14
): { adx: TimeValuePoint[]; plusDI: TimeValuePoint[]; minusDI: TimeValuePoint[] } {
  const adx: TimeValuePoint[] = [];
  const plusDI: TimeValuePoint[] = [];
  const minusDI: TimeValuePoint[] = [];
  if (candles.length < period * 2 + 1) return { adx, plusDI, minusDI };

  let trSmooth = 0;
  let plusSmooth = 0;
  let minusSmooth = 0;
  const dxVals: { time: number; dx: number }[] = [];

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    const tr = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));
    const upMove = c.high - p.high;
    const downMove = p.low - c.low;
    const pdm = upMove > downMove && upMove > 0 ? upMove : 0;
    const mdm = downMove > upMove && downMove > 0 ? downMove : 0;

    if (i <= period) {
      trSmooth += tr;
      plusSmooth += pdm;
      minusSmooth += mdm;
    } else {
      trSmooth = trSmooth - trSmooth / period + tr;
      plusSmooth = plusSmooth - plusSmooth / period + pdm;
      minusSmooth = minusSmooth - minusSmooth / period + mdm;
    }

    if (i >= period && trSmooth > 0) {
      const pdi = (plusSmooth / trSmooth) * 100;
      const mdi = (minusSmooth / trSmooth) * 100;
      plusDI.push({ time: c.time, value: pdi });
      minusDI.push({ time: c.time, value: mdi });
      const sum = pdi + mdi;
      const dx = sum > 0 ? (Math.abs(pdi - mdi) / sum) * 100 : 0;
      dxVals.push({ time: c.time, dx });
    }
  }

  if (dxVals.length >= period) {
    let smoothAdx = dxVals.slice(0, period).reduce((s, x) => s + x.dx, 0) / period;
    adx.push({ time: dxVals[period - 1].time, value: smoothAdx });
    for (let i = period; i < dxVals.length; i++) {
      smoothAdx = (smoothAdx * (period - 1) + dxVals[i].dx) / period;
      adx.push({ time: dxVals[i].time, value: smoothAdx });
    }
  }
  return { adx, plusDI, minusDI };
}

/** Commodity Channel Index (CCI) */
export function calcCCI(candles: Candle[], period = 20): TimeValuePoint[] {
  const res: TimeValuePoint[] = [];
  if (candles.length < period) return res;
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += tp[j];
    const sma = sum / period;
    let md = 0;
    for (let j = i - period + 1; j <= i; j++) md += Math.abs(tp[j] - sma);
    md /= period;
    const cci = md > 0 ? (tp[i] - sma) / (0.015 * md) : 0;
    res.push({ time: candles[i].time, value: cci });
  }
  return res;
}

/** On-Balance Volume (OBV) */
export function calcOBV(candles: Candle[]): TimeValuePoint[] {
  if (candles.length === 0) return [];
  const res: TimeValuePoint[] = [{ time: candles[0].time, value: candles[0].volume }];
  let obv = candles[0].volume;
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].close > candles[i - 1].close) obv += candles[i].volume;
    else if (candles[i].close < candles[i - 1].close) obv -= candles[i].volume;
    res.push({ time: candles[i].time, value: obv });
  }
  return res;
}

/** Williams %R */
export function calcWilliamsR(candles: Candle[], period = 14): TimeValuePoint[] {
  const res: TimeValuePoint[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      if (candles[j].high > hi) hi = candles[j].high;
      if (candles[j].low < lo) lo = candles[j].low;
    }
    const wr = hi === lo ? -50 : ((hi - candles[i].close) / (hi - lo)) * -100;
    res.push({ time: candles[i].time, value: wr });
  }
  return res;
}

/**
 * TradingView Premium: Auto Candlestick Pattern Recognition
 * Detects Hammer, Shooting Star, Bullish/Bearish Engulfing, Doji, Morning/Evening Star
 */
export interface DetectedPatternMarker {
  time: number;
  position: 'belowBar' | 'aboveBar';
  color: string;
  shape: 'arrowUp' | 'arrowDown' | 'circle';
  text: string;
}

export function detectCandlestickPatterns(candles: Candle[]): DetectedPatternMarker[] {
  const markers: DetectedPatternMarker[] = [];
  if (candles.length < 5) return markers;

  for (let i = 2; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    const p2 = candles[i - 2];

    const body = Math.abs(c.close - c.open);
    const range = Math.max(1e-9, c.high - c.low);
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const isBull = c.close > c.open;
    const isBear = c.close < c.open;

    const pBody = Math.abs(p.close - p.open);
    const pBull = p.close > p.open;
    const pBear = p.close < p.open;

    // 1. Bullish Engulfing
    if (
      isBull &&
      pBear &&
      body > pBody * 1.15 &&
      c.open <= p.close &&
      c.close >= p.open &&
      body / range > 0.55
    ) {
      markers.push({
        time: c.time,
        position: 'belowBar',
        color: '#089981',
        shape: 'arrowUp',
        text: 'BE',
      });
      continue;
    }

    // 2. Bearish Engulfing
    if (
      isBear &&
      pBull &&
      body > pBody * 1.15 &&
      c.open >= p.close &&
      c.close <= p.open &&
      body / range > 0.55
    ) {
      markers.push({
        time: c.time,
        position: 'aboveBar',
        color: '#F23645',
        shape: 'arrowDown',
        text: 'SE',
      });
      continue;
    }

    // 3. Hammer (bullish reversal pin bar)
    if (lowerWick >= body * 2.3 && upperWick <= body * 0.5 && c.low < p.low && c.low < p2.low) {
      markers.push({
        time: c.time,
        position: 'belowBar',
        color: '#089981',
        shape: 'arrowUp',
        text: 'H',
      });
      continue;
    }

    // 4. Shooting Star (bearish reversal pin bar)
    if (upperWick >= body * 2.3 && lowerWick <= body * 0.5 && c.high > p.high && c.high > p2.high) {
      markers.push({
        time: c.time,
        position: 'aboveBar',
        color: '#F23645',
        shape: 'arrowDown',
        text: 'SS',
      });
      continue;
    }

    // 5. Morning Star
    if (
      p2.close < p2.open &&
      pBody < Math.abs(p2.close - p2.open) * 0.35 &&
      isBull &&
      c.close > (p2.open + p2.close) / 2
    ) {
      markers.push({
        time: c.time,
        position: 'belowBar',
        color: '#2962FF',
        shape: 'arrowUp',
        text: 'MS',
      });
      continue;
    }

    // 6. Evening Star
    if (
      p2.close > p2.open &&
      pBody < Math.abs(p2.close - p2.open) * 0.35 &&
      isBear &&
      c.close < (p2.open + p2.close) / 2
    ) {
      markers.push({
        time: c.time,
        position: 'aboveBar',
        color: '#FF9800',
        shape: 'arrowDown',
        text: 'ES',
      });
    }
  }

  return markers.slice(-36);
}

/**
 * TradingView Premium: Auto Support & Resistance Zones (Clustered Swing Highs/Lows)
 */
export function detectAutoSR(
  candles: Candle[],
  lookback = 8
): { price: number; type: 'resistance' | 'support'; touches: number }[] {
  if (candles.length < lookback * 3) return [];
  const lastClose = candles[candles.length - 1].close;
  const rawLevels: number[] = [];

  for (let i = lookback; i < candles.length - lookback; i++) {
    let isSwingHigh = true;
    let isSwingLow = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (candles[j].high >= candles[i].high) isSwingHigh = false;
      if (candles[j].low <= candles[i].low) isSwingLow = false;
    }
    if (isSwingHigh) rawLevels.push(candles[i].high);
    if (isSwingLow) rawLevels.push(candles[i].low);
  }

  // Cluster levels within 1.2% tolerance
  const clusters: { sum: number; count: number }[] = [];
  for (const lvl of rawLevels) {
    const match = clusters.find((cl) => Math.abs(cl.sum / cl.count - lvl) / lvl < 0.012);
    if (match) {
      match.sum += lvl;
      match.count += 1;
    } else {
      clusters.push({ sum: lvl, count: 1 });
    }
  }

  return clusters
    .map((cl) => {
      const price = cl.sum / cl.count;
      return {
        price,
        type: (price >= lastClose ? 'resistance' : 'support') as 'resistance' | 'support',
        touches: cl.count,
      };
    })
    .sort((a, b) => b.touches - a.touches)
    .slice(0, 6);
}

/**
 * TradingView Premium: Monthly Seasonality Historical Returns (Jan–Dec)
 */
export function calcMonthlySeasonality(candles: Candle[]): { month: string; avgReturn: number; count: number }[] {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const buckets = Array.from({ length: 12 }, () => ({ sum: 0, count: 0 }));
  if (candles.length < 30) {
    return names.map((m) => ({ month: m, avgReturn: 0, count: 0 }));
  }

  // Group into YYYY-MM first and last closes
  const byMonth = new Map<string, { monthIdx: number; first: number; last: number }>();
  for (const c of candles) {
    const d = new Date(c.time * 1000);
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    const existing = byMonth.get(key);
    if (!existing) {
      byMonth.set(key, { monthIdx: d.getUTCMonth(), first: c.open, last: c.close });
    } else {
      existing.last = c.close;
    }
  }

  byMonth.forEach((entry) => {
    if (entry.first > 0) {
      const ret = ((entry.last - entry.first) / entry.first) * 100;
      buckets[entry.monthIdx].sum += ret;
      buckets[entry.monthIdx].count += 1;
    }
  });

  return names.map((month, idx) => ({
    month,
    avgReturn: buckets[idx].count > 0 ? buckets[idx].sum / buckets[idx].count : 0,
    count: buckets[idx].count,
  }));
}

export interface TechnicalSummary {
  score: number; // -1 (Strong Sell) to +1 (Strong Buy)
  label: 'Strong Sell' | 'Sell' | 'Neutral' | 'Buy' | 'Strong Buy';
  buyCount: number;
  neutralCount: number;
  sellCount: number;
  rsi: number;
  macdHist: number;
}

export function computeTechnicalSummary(candles: Candle[]): TechnicalSummary {
  if (candles.length < 55) {
    return {
      score: 0,
      label: 'Neutral',
      buyCount: 4,
      neutralCount: 4,
      sellCount: 4,
      rsi: 50,
      macdHist: 0,
    };
  }

  const last = candles[candles.length - 1].close;
  let buy = 0;
  let sell = 0;
  let neutral = 0;

  // Moving averages
  const periods = [10, 20, 30, 50, 100];
  for (const p of periods) {
    if (candles.length >= p) {
      const sma = calcSMA(candles, p);
      const ema = calcEMA(candles, p);
      const sv = sma[sma.length - 1]?.value ?? last;
      const ev = ema[ema.length - 1]?.value ?? last;
      if (last > sv * 1.001) buy++;
      else if (last < sv * 0.999) sell++;
      else neutral++;

      if (last > ev * 1.001) buy++;
      else if (last < ev * 0.999) sell++;
      else neutral++;
    }
  }

  // Oscillators
  const rsiArr = calcRSI(candles, 14);
  const rsi = rsiArr[rsiArr.length - 1]?.value ?? 50;
  if (rsi < 35) buy++;
  else if (rsi > 65) sell++;
  else neutral++;

  const macd = calcMACD(candles);
  const macdHist = macd.histogram[macd.histogram.length - 1]?.value ?? 0;
  if (macdHist > 0) buy++;
  else if (macdHist < 0) sell++;
  else neutral++;

  const stoch = calcStochastic(candles);
  const k = stoch.k[stoch.k.length - 1]?.value ?? 50;
  if (k < 25) buy++;
  else if (k > 75) sell++;
  else neutral++;

  const total = buy + sell + neutral || 1;
  const score = (buy - sell) / total;

  let label: TechnicalSummary['label'] = 'Neutral';
  if (score >= 0.5) label = 'Strong Buy';
  else if (score >= 0.15) label = 'Buy';
  else if (score <= -0.5) label = 'Strong Sell';
  else if (score <= -0.15) label = 'Sell';

  return {
    score,
    label,
    buyCount: buy,
    neutralCount: neutral,
    sellCount: sell,
    rsi,
    macdHist,
  };
}

export type StrategyPresetId =
  | 'ema_cross'
  | 'rsi_reversion'
  | 'bb_breakout'
  | 'supertrend_follow';

export const STRATEGY_PRESETS: Record<
  StrategyPresetId,
  { name: string; description: string; code: string }
> = {
  ema_cross: {
    name: 'EMA Crossover Strategy',
    description: 'Enters Long when Fast EMA(9) crosses above Slow EMA(21), exits on bearish cross.',
    code: `//@version=5
strategy("EMA Crossover Strategy", overlay=true, initial_capital=100000)

fastLength = input.int(9, "Fast EMA")
slowLength = input.int(21, "Slow EMA")

fastEMA = ta.ema(close, fastLength)
slowEMA = ta.ema(close, slowLength)

longCondition = ta.crossover(fastEMA, slowEMA)
exitCondition = ta.crossunder(fastEMA, slowEMA)

if (longCondition)
    strategy.entry("Long", strategy.long)

if (exitCondition)
    strategy.close("Long")

plot(fastEMA, color=#2962FF, title="Fast EMA")
plot(slowEMA, color=#FF6D00, title="Slow EMA")`,
  },
  rsi_reversion: {
    name: 'RSI Mean Reversion',
    description: 'Buys oversold dips when RSI(14) crosses above 32, takes profit above 68.',
    code: `//@version=5
strategy("RSI Mean Reversion", overlay=false, initial_capital=100000)

length = input.int(14, "RSI Length")
oversold = input.int(32, "Oversold")
overbought = input.int(68, "Overbought")

rsi = ta.rsi(close, length)

if ta.crossover(rsi, oversold)
    strategy.entry("RSI Long", strategy.long)

if ta.crossunder(rsi, overbought)
    strategy.close("RSI Long")

plot(rsi, color=#7E57C2, title="RSI")`,
  },
  bb_breakout: {
    name: 'Bollinger Band Breakout',
    description: 'Trend breakout entering when close breaks upper Bollinger Band(20, 2) and exits at basis.',
    code: `//@version=5
strategy("Bollinger Band Breakout", overlay=true, initial_capital=100000)

length = input.int(20, "BB Length")
mult = input.float(2.0, "StdDev Mult")

[middle, upper, lower] = ta.bb(close, length, mult)

if close > upper
    strategy.entry("Breakout Long", strategy.long)

if close < middle
    strategy.close("Breakout Long")`,
  },
  supertrend_follow: {
    name: 'SuperTrend Trend Rider',
    description: 'Rides sustained momentum swings using ATR(10, 3.0) SuperTrend direction flips.',
    code: `//@version=5
strategy("SuperTrend Trend Rider", overlay=true, initial_capital=100000)

atrPeriod = input.int(10, "ATR Length")
factor = input.float(3.0, "Factor")

[supertrend, direction] = ta.supertrend(factor, atrPeriod)

if ta.change(direction) < 0
    strategy.entry("ST Long", strategy.long)

if ta.change(direction) > 0
    strategy.close("ST Long")`,
  },
};

/**
 * Extracts numeric input parameters from user-edited OpenScript/Pine code so editing
 * `input.int(12, ...)` or `input.float(2.5, ...)` genuinely changes the backtest!
 */
export function parsePineInputs(code: string): Record<string, number> {
  const params: Record<string, number> = {};
  const regex = /(\w+)\s*=\s*input(?:\.(?:int|float))?\(\s*([0-9.]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    const val = parseFloat(match[2]);
    if (Number.isFinite(val)) params[match[1]] = val;
  }
  return params;
}

/**
 * Executes a real historical backtest on the active candle series.
 * When custom Pine v5/v6 strategy code is provided, compiles and executes it directly
 * via the OpenScript Pine v5/v6 runtime!
 */
export function runBacktest(
  candles: Candle[],
  presetId: StrategyPresetId,
  initialCapital = 100000,
  customCode?: string
): BacktestResult {
  if (customCode && customCode.trim().length > 0 && candles.length >= 10) {
    const compiled = executePineScript(customCode, candles);
    if (compiled.ok && compiled.backtest) {
      return compiled.backtest;
    }
  }
  const preset = STRATEGY_PRESETS[presetId];
  const parsed = customCode ? parsePineInputs(customCode) : {};
  const fastLen = Math.max(2, Math.round(parsed.fastLength ?? 9));
  const slowLen = Math.max(fastLen + 1, Math.round(parsed.slowLength ?? 21));
  const rsiLen = Math.max(2, Math.round(parsed.length ?? 14));
  const rsiOversold = parsed.oversold ?? 34;
  const rsiOverbought = parsed.overbought ?? 66;
  const bbLen = Math.max(5, Math.round(parsed.length ?? 20));
  const bbMult = parsed.mult ?? 2;
  const stLen = Math.max(3, Math.round(parsed.atrPeriod ?? 10));
  const stFactor = parsed.factor ?? 3;

  const trades: BacktestTrade[] = [];
  const markers: BacktestResult['markers'] = [];
  const equityCurve: { time: number; value: number }[] = [];

  // Precompute indicator lookup maps using parsed script inputs
  const emaFast = new Map(calcEMA(candles, fastLen).map((p) => [p.time, p.value]));
  const emaSlow = new Map(calcEMA(candles, slowLen).map((p) => [p.time, p.value]));
  const rsiMap = new Map(calcRSI(candles, rsiLen).map((p) => [p.time, p.value]));
  const bb = calcBollingerBands(candles, bbLen, bbMult);
  const bbUpper = new Map(bb.upper.map((p) => [p.time, p.value]));
  const bbMid = new Map(bb.middle.map((p) => [p.time, p.value]));
  const stMap = new Map(calcSuperTrend(candles, stLen, stFactor).map((p) => [p.time, p.trend]));

  let equity = initialCapital;
  let peakEquity = initialCapital;
  let maxDrawdown = 0;
  let maxDrawdownPercent = 0;
  let inPosition = false;
  let entryPrice = 0;
  let entryTime = 0;
  let positionQty = 0;

  for (let i = 2; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];

    let enterLong = false;
    let exitLong = false;

    if (presetId === 'ema_cross') {
      const f = emaFast.get(c.time);
      const s = emaSlow.get(c.time);
      const pf = emaFast.get(prev.time);
      const ps = emaSlow.get(prev.time);
      if (f !== undefined && s !== undefined && pf !== undefined && ps !== undefined) {
        if (pf <= ps && f > s) enterLong = true;
        if (pf >= ps && f < s) exitLong = true;
      }
    } else if (presetId === 'rsi_reversion') {
      const r = rsiMap.get(c.time);
      const pr = rsiMap.get(prev.time);
      if (r !== undefined && pr !== undefined) {
        if (pr <= rsiOversold && r > rsiOversold) enterLong = true;
        if (pr >= rsiOverbought && r < rsiOverbought) exitLong = true;
      }
    } else if (presetId === 'bb_breakout') {
      const u = bbUpper.get(c.time);
      const m = bbMid.get(c.time);
      if (u !== undefined && m !== undefined) {
        if (c.close > u) enterLong = true;
        if (c.close < m) exitLong = true;
      }
    } else if (presetId === 'supertrend_follow') {
      const tr = stMap.get(c.time);
      const ptr = stMap.get(prev.time);
      if (tr !== undefined && ptr !== undefined) {
        if (ptr === -1 && tr === 1) enterLong = true;
        if (ptr === 1 && tr === -1) exitLong = true;
      }
    }

    if (!inPosition && enterLong) {
      inPosition = true;
      entryPrice = c.close;
      entryTime = c.time;
      positionQty = (equity * 0.95) / entryPrice;
      markers.push({
        time: c.time,
        position: 'belowBar',
        color: '#2962FF',
        shape: 'arrowUp',
        text: 'Long',
      });
    } else if (inPosition && (exitLong || i === candles.length - 1)) {
      const exitPrice = c.close;
      const pnl = (exitPrice - entryPrice) * positionQty;
      const pnlPercent = ((exitPrice - entryPrice) / entryPrice) * 100;
      equity += pnl;
      inPosition = false;

      trades.push({
        id: trades.length + 1,
        side: 'Long',
        entryTime,
        entryPrice,
        exitTime: c.time,
        exitPrice,
        pnl,
        pnlPercent,
        cumulativePnl: equity - initialCapital,
      });

      markers.push({
        time: c.time,
        position: 'aboveBar',
        color: pnl >= 0 ? '#089981' : '#F23645',
        shape: 'arrowDown',
        text: pnl >= 0 ? `+${pnlPercent.toFixed(1)}%` : `${pnlPercent.toFixed(1)}%`,
      });
    }

    const markToMarket = inPosition
      ? equity + (c.close - entryPrice) * positionQty
      : equity;

    if (markToMarket > peakEquity) peakEquity = markToMarket;
    const dd = peakEquity - markToMarket;
    const ddPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
    if (dd > maxDrawdown) {
      maxDrawdown = dd;
      maxDrawdownPercent = ddPct;
    }

    equityCurve.push({ time: c.time, value: markToMarket });
  }

  const winningTrades = trades.filter((t) => t.pnl > 0);
  const losingTrades = trades.filter((t) => t.pnl <= 0);
  const grossProfit = winningTrades.reduce((a, t) => a + t.pnl, 0);
  const grossLoss = Math.abs(losingTrades.reduce((a, t) => a + t.pnl, 0));
  const netProfit = equity - initialCapital;

  // Deep Backtesting Pro Metrics: Sharpe, Sortino, Buy & Hold, Max Consecutive Wins/Losses
  const firstClose = candles[0]?.close ?? 1;
  const lastClose = candles[candles.length - 1]?.close ?? firstClose;
  const buyAndHoldPercent = firstClose > 0 ? ((lastClose - firstClose) / firstClose) * 100 : 0;

  const tradeReturns = trades.map((t) => t.pnlPercent / 100);
  const meanRet =
    tradeReturns.length > 0
      ? tradeReturns.reduce((a, b) => a + b, 0) / tradeReturns.length
      : 0;
  const stdRet =
    tradeReturns.length > 1
      ? Math.sqrt(
          tradeReturns.reduce((s, r) => s + (r - meanRet) ** 2, 0) / tradeReturns.length
        )
      : 0;
  const downReturns = tradeReturns.filter((r) => r < 0);
  const downDev =
    downReturns.length > 0
      ? Math.sqrt(downReturns.reduce((s, r) => s + r * r, 0) / downReturns.length)
      : 0;
  const sharpeRatio = stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(Math.max(1, trades.length)) : 0;
  const sortinoRatio =
    downDev > 0 ? (meanRet / downDev) * Math.sqrt(Math.max(1, trades.length)) : sharpeRatio;

  let maxConsecutiveWins = 0;
  let maxConsecutiveLosses = 0;
  let curW = 0;
  let curL = 0;
  let largestWin = 0;
  let largestLoss = 0;
  for (const t of trades) {
    if (t.pnl > 0) {
      curW++;
      curL = 0;
      if (curW > maxConsecutiveWins) maxConsecutiveWins = curW;
      if (t.pnl > largestWin) largestWin = t.pnl;
    } else {
      curL++;
      curW = 0;
      if (curL > maxConsecutiveLosses) maxConsecutiveLosses = curL;
      if (t.pnl < largestLoss) largestLoss = t.pnl;
    }
  }

  return {
    strategyName: preset.name,
    netProfit,
    netProfitPercent: (netProfit / initialCapital) * 100,
    buyAndHoldPercent,
    sharpeRatio,
    sortinoRatio,
    largestWin,
    largestLoss,
    maxConsecutiveWins,
    maxConsecutiveLosses,
    totalTrades: trades.length,
    winningTrades: winningTrades.length,
    losingTrades: losingTrades.length,
    winRate: trades.length > 0 ? (winningTrades.length / trades.length) * 100 : 0,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0,
    maxDrawdown,
    maxDrawdownPercent,
    avgTrade: trades.length > 0 ? netProfit / trades.length : 0,
    equityCurve,
    trades,
    markers,
  };
}
