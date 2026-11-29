import { Candle } from '@/types/trading';

// ---------------- Value Representation ----------------

export interface PinePlotRef {
  __kind: 'plotRef';
  id: string;
}

export interface PineHlineRef {
  __kind: 'hlineRef';
  id: string;
}

export interface PineTuple {
  __kind: 'tuple';
  values: PineValue[];
}

export interface PineNamespace {
  __kind: 'namespace';
  name: string;
}

export type PineValue =
  | number
  | boolean
  | string
  | null // represents Pine `na`
  | PinePlotRef
  | PineHlineRef
  | PineTuple
  | PineNamespace;

export function isNa(v: PineValue | undefined): boolean {
  return v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v));
}

export function toNum(v: PineValue | undefined): number {
  if (v === null || v === undefined) return NaN;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

export function toBool(v: PineValue | undefined): boolean {
  if (v === null || v === undefined) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) && v !== 0;
  if (typeof v === 'string') return v.length > 0;
  return true;
}

export function toStr(v: PineValue | undefined): string {
  if (isNa(v)) return 'NaN';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  return '';
}

// ---------------- Colors ----------------

export const PINE_COLORS: Record<string, string> = {
  aqua: '#00BCD4',
  black: '#363A45',
  blue: '#2962FF',
  fuchsia: '#E040FB',
  gray: '#787B86',
  green: '#089981',
  lime: '#00E676',
  maroon: '#880E4F',
  navy: '#311B92',
  olive: '#808000',
  orange: '#FF9800',
  purple: '#9C27B0',
  red: '#F23645',
  silver: '#B2B5BE',
  teal: '#089981',
  white: '#FFFFFF',
  yellow: '#FFEB3B',
};

function parseColorToRgba(col: string): [number, number, number, number] {
  const c = col.trim();
  if (c.startsWith('#')) {
    const hex = c.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        1,
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        1,
      ];
    }
    if (hex.length === 8) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        parseInt(hex.slice(6, 8), 16) / 255,
      ];
    }
  }
  const rgbaMatch = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (rgbaMatch) {
    return [
      Number(rgbaMatch[1]),
      Number(rgbaMatch[2]),
      Number(rgbaMatch[3]),
      rgbaMatch[4] !== undefined ? Number(rgbaMatch[4]) : 1,
    ];
  }
  return [41, 98, 255, 1];
}

export function pineColorNew(col: PineValue, transp: PineValue): string {
  if (isNa(col)) return 'rgba(41, 98, 255, 0)';
  const [r, g, b] = parseColorToRgba(String(col));
  const t = isNa(transp) ? 0 : Math.max(0, Math.min(100, toNum(transp)));
  const alpha = Number((1 - t / 100).toFixed(3));
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}

export function pineColorRgb(r: PineValue, g: PineValue, b: PineValue, transp?: PineValue): string {
  const rv = Math.max(0, Math.min(255, Math.round(toNum(r) || 0)));
  const gv = Math.max(0, Math.min(255, Math.round(toNum(g) || 0)));
  const bv = Math.max(0, Math.min(255, Math.round(toNum(b) || 0)));
  const t = transp !== undefined && !isNa(transp) ? Math.max(0, Math.min(100, toNum(transp))) : 0;
  const alpha = Number((1 - t / 100).toFixed(3));
  return `rgba(${rv}, ${gv}, ${bv}, ${alpha})`;
}

export function pineColorFromGradient(
  value: PineValue,
  bottomVal: PineValue,
  topVal: PineValue,
  bottomColor: PineValue,
  topColor: PineValue
): string {
  const v = toNum(value);
  const lo = toNum(bottomVal);
  const hi = toNum(topVal);
  if (!Number.isFinite(v) || !Number.isFinite(lo) || !Number.isFinite(hi)) {
    return String(bottomColor ?? '#2962FF');
  }
  const frac = hi === lo ? 0.5 : Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  const [r1, g1, b1, a1] = parseColorToRgba(String(bottomColor ?? '#2962FF'));
  const [r2, g2, b2, a2] = parseColorToRgba(String(topColor ?? '#F23645'));
  const r = Math.round(r1 + (r2 - r1) * frac);
  const g = Math.round(g1 + (g2 - g1) * frac);
  const b = Math.round(b1 + (b2 - b1) * frac);
  const a = Number((a1 + (a2 - a1) * frac).toFixed(3));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// ---------------- Namespace Constants ----------------

export const PINE_NAMESPACE_CONSTANTS: Record<string, Record<string, PineValue>> = {
  color: PINE_COLORS,
  math: {
    pi: Math.PI,
    e: Math.E,
    phi: 1.618033988749895,
    rphi: 0.6180339887498949,
  },
  plot: {
    style_line: 'line',
    style_stepline: 'stepline',
    style_stepline_diamond: 'stepline',
    style_histogram: 'histogram',
    style_columns: 'columns',
    style_area: 'area',
    style_areabr: 'area',
    style_circles: 'circles',
    style_cross: 'cross',
    style_linebr: 'linebr',
  },
  hline: {
    style_solid: 'solid',
    style_dashed: 'dashed',
    style_dotted: 'dotted',
  },
  shape: {
    triangleup: 'arrowUp',
    triangledown: 'arrowDown',
    arrowup: 'arrowUp',
    arrowdown: 'arrowDown',
    labelup: 'arrowUp',
    labeldown: 'arrowDown',
    circle: 'circle',
    cross: 'circle',
    xcross: 'circle',
    diamond: 'circle',
    flag: 'square',
    square: 'square',
  },
  location: {
    abovebar: 'aboveBar',
    belowbar: 'belowBar',
    top: 'aboveBar',
    bottom: 'belowBar',
    absolute: 'inBar',
  },
  size: {
    auto: 'auto',
    tiny: 'tiny',
    small: 'small',
    normal: 'normal',
    large: 'large',
    huge: 'huge',
  },
  format: {
    inherit: 'inherit',
    price: 'price',
    volume: 'volume',
    percent: 'percent',
  },
  display: {
    all: 'all',
    none: 'none',
    pane: 'pane',
    data_window: 'data_window',
    price_scale: 'price_scale',
    status_line: 'status_line',
  },
  scale: {
    right: 'right',
    left: 'left',
    none: 'none',
  },
  strategy: {
    long: 'long',
    short: 'short',
    cash: 'cash',
    fixed: 'fixed',
    percent_of_equity: 'percent_of_equity',
  },
  barmerge: {
    gaps_off: 'gaps_off',
    gaps_on: 'gaps_on',
    lookahead_off: 'lookahead_off',
    lookahead_on: 'lookahead_on',
  },
  timeframe: {
    period: '1D',
    isintraday: true,
    isdaily: false,
    isweekly: false,
    ismonthly: false,
  },
  syminfo: {
    ticker: 'OPEN',
    tickerid: 'OPEN',
    mintick: 0.01,
    pointvalue: 1,
    currency: 'USD',
  },
  barstate: {
    isfirst: false,
    islast: false,
    ishistory: true,
    isrealtime: false,
    isconfirmed: true,
  },
};

export const ROOT_NAMESPACES = new Set([
  'ta',
  'math',
  'color',
  'str',
  'input',
  'plot',
  'hline',
  'shape',
  'location',
  'size',
  'format',
  'display',
  'scale',
  'strategy',
  'barmerge',
  'timeframe',
  'syminfo',
  'barstate',
]);

// ---------------- Argument Resolver ----------------

export interface ResolvedArg {
  name?: string;
  value: PineValue;
}

export function resolveArgs(
  args: ResolvedArg[],
  paramNames: string[]
): Record<string, PineValue | undefined> {
  const out: Record<string, PineValue | undefined> = {};
  let posIdx = 0;
  for (const a of args) {
    if (a.name) {
      out[a.name] = a.value;
    } else {
      while (posIdx < paramNames.length && out[paramNames[posIdx]] !== undefined) {
        posIdx++;
      }
      if (posIdx < paramNames.length) {
        out[paramNames[posIdx]] = a.value;
        posIdx++;
      }
    }
  }
  return out;
}

// ---------------- Stateful Bar-by-Bar TA Engine ----------------

interface SeriesBuffer {
  values: number[];
}

interface EmaState {
  prev: number;
  count: number;
  seedSum: number;
}

interface RsiState {
  prevSrc: number;
  avgGain: number;
  avgLoss: number;
  seedGain: number;
  seedLoss: number;
  count: number;
}

interface SuperTrendState {
  finalUpper: number;
  finalLower: number;
  trend: number; // -1 = up (Pine convention: direction < 0 is bullish!), +1 = down
  initialized: boolean;
  prevClose: number;
}

interface VwapState {
  cumPV: number;
  cumV: number;
  lastDay: number;
}

interface SarState {
  bull: boolean;
  af: number;
  ep: number;
  sar: number;
  initialized: boolean;
}

interface DmiState {
  prevHigh: number;
  prevLow: number;
  prevClose: number;
  trSmooth: number;
  plusSmooth: number;
  minusSmooth: number;
  adxSmooth: number;
  dxHistory: number[];
  count: number;
}

export class TaStateStore {
  private buffers = new Map<string, SeriesBuffer>();
  private emaStates = new Map<string, EmaState>();
  private rsiStates = new Map<string, RsiState>();
  private stStates = new Map<string, SuperTrendState>();
  private vwapStates = new Map<string, VwapState>();
  private sarStates = new Map<string, SarState>();
  private dmiStates = new Map<string, DmiState>();
  private scalarStates = new Map<string, number>();

  private pushSeries(key: string, barIdx: number, val: number): number[] {
    let buf = this.buffers.get(key);
    if (!buf) {
      buf = { values: [] };
      this.buffers.set(key, buf);
    }
    buf.values[barIdx] = val;
    return buf.values;
  }

  public tr(candles: Candle[], barIdx: number, handleNa = false): number {
    const c = candles[barIdx];
    if (barIdx === 0) {
      return handleNa ? c.high - c.low : NaN;
    }
    const prevClose = candles[barIdx - 1].close;
    return Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
  }

  public sma(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let sum = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      const v = arr[i];
      if (!Number.isFinite(v)) return NaN;
      sum += v;
    }
    return sum / n;
  }

  public ema(key: string, barIdx: number, src: number, len: number): number {
    const n = Math.max(1, Math.floor(len));
    let st = this.emaStates.get(key);
    if (!st) {
      st = { prev: NaN, count: 0, seedSum: 0 };
      this.emaStates.set(key, st);
    }
    if (!Number.isFinite(src)) return st.prev;
    if (!Number.isFinite(st.prev)) {
      st.seedSum += src;
      st.count += 1;
      if (st.count < n) return NaN;
      st.prev = st.seedSum / n;
      return st.prev;
    }
    const alpha = 2 / (n + 1);
    st.prev = alpha * src + (1 - alpha) * st.prev;
    return st.prev;
  }

  public rma(key: string, barIdx: number, src: number, len: number): number {
    const n = Math.max(1, Math.floor(len));
    let st = this.emaStates.get(key);
    if (!st) {
      st = { prev: NaN, count: 0, seedSum: 0 };
      this.emaStates.set(key, st);
    }
    if (!Number.isFinite(src)) return st.prev;
    if (!Number.isFinite(st.prev)) {
      st.seedSum += src;
      st.count += 1;
      if (st.count < n) return NaN;
      st.prev = st.seedSum / n;
      return st.prev;
    }
    const alpha = 1 / n;
    st.prev = alpha * src + (1 - alpha) * st.prev;
    return st.prev;
  }

  public wma(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let norm = 0;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = arr[barIdx - i];
      if (!Number.isFinite(v)) return NaN;
      const w = n - i;
      sum += v * w;
      norm += w;
    }
    return sum / norm;
  }

  public vwma(key: string, barIdx: number, src: number, vol: number, len: number): number {
    const pv = this.sma(`${key}:pv`, barIdx, src * vol, len);
    const v = this.sma(`${key}:v`, barIdx, vol, len);
    if (!Number.isFinite(pv) || !Number.isFinite(v) || v === 0) return NaN;
    return pv / v;
  }

  public hma(key: string, barIdx: number, src: number, len: number): number {
    const n = Math.max(2, Math.floor(len));
    const half = Math.max(1, Math.floor(n / 2));
    const sqrtN = Math.max(1, Math.round(Math.sqrt(n)));
    const w1 = this.wma(`${key}:h1`, barIdx, src, half);
    const w2 = this.wma(`${key}:h2`, barIdx, src, n);
    return this.wma(`${key}:h3`, barIdx, 2 * w1 - w2, sqrtN);
  }

  public swma(key: string, barIdx: number, src: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    if (barIdx < 3) return NaN;
    const v0 = arr[barIdx];
    const v1 = arr[barIdx - 1];
    const v2 = arr[barIdx - 2];
    const v3 = arr[barIdx - 3];
    if (![v0, v1, v2, v3].every(Number.isFinite)) return NaN;
    return (v3 + 2 * v2 + 2 * v1 + v0) / 6;
  }

  public linreg(key: string, barIdx: number, src: number, len: number, offset = 0): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(2, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumX2 = 0;
    for (let i = 0; i < n; i++) {
      const y = arr[barIdx - n + 1 + i];
      if (!Number.isFinite(y)) return NaN;
      sumX += i;
      sumY += y;
      sumXY += i * y;
      sumX2 += i * i;
    }
    const denom = n * sumX2 - sumX * sumX;
    if (denom === 0) return NaN;
    const slope = (n * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / n;
    return intercept + slope * (n - 1 - offset);
  }

  public stdev(key: string, barIdx: number, src: number, len: number): number {
    const variance = this.variance(key, barIdx, src, len);
    return Number.isFinite(variance) ? Math.sqrt(Math.max(0, variance)) : NaN;
  }

  public variance(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let sum = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      if (!Number.isFinite(arr[i])) return NaN;
      sum += arr[i];
    }
    const mean = sum / n;
    let sq = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      const d = arr[i] - mean;
      sq += d * d;
    }
    return sq / n;
  }

  public dev(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let sum = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      if (!Number.isFinite(arr[i])) return NaN;
      sum += arr[i];
    }
    const mean = sum / n;
    let md = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      md += Math.abs(arr[i] - mean);
    }
    return md / n;
  }

  public rsi(key: string, barIdx: number, src: number, len: number): number {
    const n = Math.max(1, Math.floor(len));
    let st = this.rsiStates.get(key);
    if (!st) {
      st = { prevSrc: NaN, avgGain: NaN, avgLoss: NaN, seedGain: 0, seedLoss: 0, count: 0 };
      this.rsiStates.set(key, st);
    }
    if (!Number.isFinite(src)) return NaN;
    if (!Number.isFinite(st.prevSrc)) {
      st.prevSrc = src;
      return NaN;
    }
    const diff = src - st.prevSrc;
    st.prevSrc = src;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    if (!Number.isFinite(st.avgGain)) {
      st.seedGain += gain;
      st.seedLoss += loss;
      st.count += 1;
      if (st.count < n) return NaN;
      st.avgGain = st.seedGain / n;
      st.avgLoss = st.seedLoss / n;
    } else {
      st.avgGain = (st.avgGain * (n - 1) + gain) / n;
      st.avgLoss = (st.avgLoss * (n - 1) + loss) / n;
    }
    if (st.avgLoss === 0) return 100;
    if (st.avgGain === 0) return 0;
    return 100 - 100 / (1 + st.avgGain / st.avgLoss);
  }

  public macd(
    key: string,
    barIdx: number,
    src: number,
    fastLen: number,
    slowLen: number,
    sigLen: number
  ): [number, number, number] {
    const f = this.ema(`${key}:f`, barIdx, src, fastLen);
    const s = this.ema(`${key}:s`, barIdx, src, slowLen);
    const macdLine = Number.isFinite(f) && Number.isFinite(s) ? f - s : NaN;
    const signalLine = this.ema(`${key}:sig`, barIdx, macdLine, sigLen);
    const histLine = Number.isFinite(macdLine) && Number.isFinite(signalLine) ? macdLine - signalLine : NaN;
    return [macdLine, signalLine, histLine];
  }

  public bb(
    key: string,
    barIdx: number,
    src: number,
    len: number,
    mult: number
  ): [number, number, number] {
    const basis = this.sma(`${key}:m`, barIdx, src, len);
    const sd = this.stdev(`${key}:sd`, barIdx, src, len);
    if (!Number.isFinite(basis) || !Number.isFinite(sd)) return [NaN, NaN, NaN];
    return [basis, basis + mult * sd, basis - mult * sd];
  }

  public bbw(key: string, barIdx: number, src: number, len: number, mult: number): number {
    const [mid, up, lo] = this.bb(key, barIdx, src, len, mult);
    if (!Number.isFinite(mid) || mid === 0) return NaN;
    return (up - lo) / mid;
  }

  public atr(key: string, candles: Candle[], barIdx: number, len: number): number {
    const trVal = this.tr(candles, barIdx, true);
    return this.rma(`${key}:atr`, barIdx, trVal, len);
  }

  public kc(
    key: string,
    candles: Candle[],
    barIdx: number,
    src: number,
    len: number,
    mult: number
  ): [number, number, number] {
    const mid = this.ema(`${key}:kcm`, barIdx, src, len);
    const range = this.atr(`${key}:kca`, candles, barIdx, len);
    if (!Number.isFinite(mid) || !Number.isFinite(range)) return [NaN, NaN, NaN];
    return [mid, mid + mult * range, mid - mult * range];
  }

  public supertrend(
    key: string,
    candles: Candle[],
    barIdx: number,
    factor: number,
    atrPeriod: number
  ): [number, number] {
    const atrVal = this.atr(`${key}:st_atr`, candles, barIdx, atrPeriod);
    const c = candles[barIdx];
    let st = this.stStates.get(key);
    if (!st) {
      st = { finalUpper: 0, finalLower: 0, trend: -1, initialized: false, prevClose: c.close };
      this.stStates.set(key, st);
    }
    if (!Number.isFinite(atrVal)) {
      st.prevClose = c.close;
      return [NaN, NaN];
    }

    const hl2 = (c.high + c.low) / 2;
    const basicUpper = hl2 + factor * atrVal;
    const basicLower = hl2 - factor * atrVal;

    if (!st.initialized) {
      st.finalUpper = basicUpper;
      st.finalLower = basicLower;
      st.trend = c.close >= hl2 ? -1 : 1; // Pine convention: direction < 0 is uptrend!
      st.initialized = true;
    } else {
      st.finalUpper =
        basicUpper < st.finalUpper || st.prevClose > st.finalUpper
          ? basicUpper
          : st.finalUpper;
      st.finalLower =
        basicLower > st.finalLower || st.prevClose < st.finalLower
          ? basicLower
          : st.finalLower;

      if (st.trend === -1 && c.close < st.finalLower) {
        st.trend = 1;
      } else if (st.trend === 1 && c.close > st.finalUpper) {
        st.trend = -1;
      }
    }
    st.prevClose = c.close;
    const val = st.trend < 0 ? st.finalLower : st.finalUpper;
    return [val, st.trend];
  }

  public stoch(
    key: string,
    barIdx: number,
    src: number,
    high: number,
    low: number,
    len: number
  ): number {
    const hi = this.highest(`${key}:hi`, barIdx, high, len);
    const lo = this.lowest(`${key}:lo`, barIdx, low, len);
    if (!Number.isFinite(hi) || !Number.isFinite(lo) || !Number.isFinite(src)) return NaN;
    return hi === lo ? 50 : ((src - lo) / (hi - lo)) * 100;
  }

  public cci(key: string, barIdx: number, src: number, len: number): number {
    const ma = this.sma(`${key}:m`, barIdx, src, len);
    const md = this.dev(`${key}:d`, barIdx, src, len);
    if (!Number.isFinite(ma) || !Number.isFinite(md) || md === 0) return NaN;
    return (src - ma) / (0.015 * md);
  }

  public dmi(
    key: string,
    candles: Candle[],
    barIdx: number,
    diLen: number,
    adxSmoothLen: number
  ): [number, number, number] {
    const c = candles[barIdx];
    let st = this.dmiStates.get(key);
    if (!st) {
      st = {
        prevHigh: c.high,
        prevLow: c.low,
        prevClose: c.close,
        trSmooth: 0,
        plusSmooth: 0,
        minusSmooth: 0,
        adxSmooth: NaN,
        dxHistory: [],
        count: 0,
      };
      this.dmiStates.set(key, st);
      return [NaN, NaN, NaN];
    }

    const trVal = Math.max(
      c.high - c.low,
      Math.abs(c.high - st.prevClose),
      Math.abs(c.low - st.prevClose)
    );
    const upMove = c.high - st.prevHigh;
    const downMove = st.prevLow - c.low;
    const pdm = upMove > downMove && upMove > 0 ? upMove : 0;
    const mdm = downMove > upMove && downMove > 0 ? downMove : 0;

    st.prevHigh = c.high;
    st.prevLow = c.low;
    st.prevClose = c.close;
    st.count += 1;

    if (st.count <= diLen) {
      st.trSmooth += trVal;
      st.plusSmooth += pdm;
      st.minusSmooth += mdm;
    } else {
      st.trSmooth = st.trSmooth - st.trSmooth / diLen + trVal;
      st.plusSmooth = st.plusSmooth - st.plusSmooth / diLen + pdm;
      st.minusSmooth = st.minusSmooth - st.minusSmooth / diLen + mdm;
    }

    if (st.count < diLen || st.trSmooth === 0) return [NaN, NaN, NaN];
    const pdi = (st.plusSmooth / st.trSmooth) * 100;
    const mdi = (st.minusSmooth / st.trSmooth) * 100;
    const sum = pdi + mdi;
    const dx = sum > 0 ? (Math.abs(pdi - mdi) / sum) * 100 : 0;
    st.dxHistory.push(dx);

    if (st.dxHistory.length < adxSmoothLen) {
      return [pdi, mdi, NaN];
    }
    if (!Number.isFinite(st.adxSmooth)) {
      st.adxSmooth =
        st.dxHistory.reduce((acc, v) => acc + v, 0) / st.dxHistory.length;
    } else {
      st.adxSmooth = (st.adxSmooth * (adxSmoothLen - 1) + dx) / adxSmoothLen;
    }
    return [pdi, mdi, st.adxSmooth];
  }

  public vwap(key: string, candles: Candle[], barIdx: number, src: number): number {
    const c = candles[barIdx];
    let st = this.vwapStates.get(key);
    if (!st) {
      st = { cumPV: 0, cumV: 0, lastDay: -1 };
      this.vwapStates.set(key, st);
    }
    const day = Math.floor(c.time / 86400);
    const isIntraday =
      candles.length > 2 && candles[1].time - candles[0].time < 86400;
    if (isIntraday && day !== st.lastDay) {
      st.cumPV = 0;
      st.cumV = 0;
      st.lastDay = day;
    }
    const val = Number.isFinite(src) ? src : (c.high + c.low + c.close) / 3;
    st.cumPV += val * c.volume;
    st.cumV += c.volume;
    return st.cumV > 0 ? st.cumPV / st.cumV : val;
  }

  public sar(
    key: string,
    candles: Candle[],
    barIdx: number,
    start: number,
    inc: number,
    maxVal: number
  ): number {
    const c = candles[barIdx];
    let st = this.sarStates.get(key);
    if (!st) {
      st = {
        bull: true,
        af: start,
        ep: c.high,
        sar: c.low,
        initialized: false,
      };
      this.sarStates.set(key, st);
      return NaN;
    }
    if (!st.initialized) {
      const prev = candles[barIdx - 1];
      st.bull = c.close >= prev.close;
      st.af = start;
      st.ep = st.bull ? prev.high : prev.low;
      st.sar = st.bull ? prev.low : prev.high;
      st.initialized = true;
    }
    st.sar = st.sar + st.af * (st.ep - st.sar);
    const prev1 = candles[Math.max(0, barIdx - 1)];
    const prev2 = candles[Math.max(0, barIdx - 2)];
    if (st.bull) {
      st.sar = Math.min(st.sar, prev1.low, prev2.low);
      if (c.low < st.sar) {
        st.bull = false;
        st.sar = st.ep;
        st.ep = c.low;
        st.af = start;
      } else if (c.high > st.ep) {
        st.ep = c.high;
        st.af = Math.min(maxVal, st.af + inc);
      }
    } else {
      st.sar = Math.max(st.sar, prev1.high, prev2.high);
      if (c.high > st.sar) {
        st.bull = true;
        st.sar = st.ep;
        st.ep = c.high;
        st.af = start;
      } else if (c.low < st.ep) {
        st.ep = c.low;
        st.af = Math.min(maxVal, st.af + inc);
      }
    }
    return st.sar;
  }

  public highest(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let hi = -Infinity;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      const v = arr[i];
      if (!Number.isFinite(v)) return NaN;
      if (v > hi) hi = v;
    }
    return hi;
  }

  public lowest(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let lo = Infinity;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      const v = arr[i];
      if (!Number.isFinite(v)) return NaN;
      if (v < lo) lo = v;
    }
    return lo;
  }

  public highestbars(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let hi = -Infinity;
    let hiOff = 0;
    for (let off = 0; off < n; off++) {
      const v = arr[barIdx - off];
      if (!Number.isFinite(v)) return NaN;
      if (v > hi) {
        hi = v;
        hiOff = -off;
      }
    }
    return hiOff;
  }

  public lowestbars(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let lo = Infinity;
    let loOff = 0;
    for (let off = 0; off < n; off++) {
      const v = arr[barIdx - off];
      if (!Number.isFinite(v)) return NaN;
      if (v < lo) {
        lo = v;
        loOff = -off;
      }
    }
    return loOff;
  }

  public pivothigh(key: string, barIdx: number, src: number, left: number, right: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const l = Math.max(1, Math.floor(left));
    const r = Math.max(1, Math.floor(right));
    const pivotIdx = barIdx - r;
    if (pivotIdx < l) return NaN;
    const val = arr[pivotIdx];
    if (!Number.isFinite(val)) return NaN;
    for (let i = pivotIdx - l; i <= pivotIdx + r; i++) {
      if (i === pivotIdx) continue;
      if (!Number.isFinite(arr[i]) || arr[i] >= val) return NaN;
    }
    return val;
  }

  public pivotlow(key: string, barIdx: number, src: number, left: number, right: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const l = Math.max(1, Math.floor(left));
    const r = Math.max(1, Math.floor(right));
    const pivotIdx = barIdx - r;
    if (pivotIdx < l) return NaN;
    const val = arr[pivotIdx];
    if (!Number.isFinite(val)) return NaN;
    for (let i = pivotIdx - l; i <= pivotIdx + r; i++) {
      if (i === pivotIdx) continue;
      if (!Number.isFinite(arr[i]) || arr[i] <= val) return NaN;
    }
    return val;
  }

  public change(key: string, barIdx: number, src: number, len = 1): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n) return NaN;
    const prev = arr[barIdx - n];
    if (!Number.isFinite(src) || !Number.isFinite(prev)) return NaN;
    return src - prev;
  }

  public roc(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n) return NaN;
    const prev = arr[barIdx - n];
    if (!Number.isFinite(src) || !Number.isFinite(prev) || prev === 0) return NaN;
    return ((src - prev) / prev) * 100;
  }

  public cmo(key: string, barIdx: number, src: number, len: number): number {
    const ch = this.change(`${key}:ch`, barIdx, src, 1);
    const upArr = this.pushSeries(`${key}:u`, barIdx, ch > 0 ? ch : 0);
    const dnArr = this.pushSeries(`${key}:d`, barIdx, ch < 0 ? -ch : 0);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n) return NaN;
    let sumU = 0;
    let sumD = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      sumU += upArr[i] || 0;
      sumD += dnArr[i] || 0;
    }
    const tot = sumU + sumD;
    return tot === 0 ? 0 : ((sumU - sumD) / tot) * 100;
  }

  public mfi(key: string, barIdx: number, src: number, vol: number, len: number): number {
    const ch = this.change(`${key}:ch`, barIdx, src, 1);
    const pos = this.pushSeries(`${key}:pos`, barIdx, ch > 0 ? src * vol : 0);
    const neg = this.pushSeries(`${key}:neg`, barIdx, ch < 0 ? src * vol : 0);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n) return NaN;
    let sumP = 0;
    let sumN = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      sumP += pos[i] || 0;
      sumN += neg[i] || 0;
    }
    if (sumN === 0) return 100;
    return 100 - 100 / (1 + sumP / sumN);
  }

  public obv(key: string, candles: Candle[], barIdx: number): number {
    let prev = this.scalarStates.get(key) ?? 0;
    if (barIdx === 0) {
      prev = candles[0].volume;
    } else {
      const diff = candles[barIdx].close - candles[barIdx - 1].close;
      if (diff > 0) prev += candles[barIdx].volume;
      else if (diff < 0) prev -= candles[barIdx].volume;
    }
    this.scalarStates.set(key, prev);
    return prev;
  }

  public crossover(key: string, barIdx: number, a: number, b: number): boolean {
    const arrA = this.pushSeries(`${key}:a`, barIdx, a);
    const arrB = this.pushSeries(`${key}:b`, barIdx, b);
    if (barIdx < 1) return false;
    const pa = arrA[barIdx - 1];
    const pb = arrB[barIdx - 1];
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(pa) || !Number.isFinite(pb)) {
      return false;
    }
    return pa <= pb && a > b;
  }

  public crossunder(key: string, barIdx: number, a: number, b: number): boolean {
    const arrA = this.pushSeries(`${key}:a`, barIdx, a);
    const arrB = this.pushSeries(`${key}:b`, barIdx, b);
    if (barIdx < 1) return false;
    const pa = arrA[barIdx - 1];
    const pb = arrB[barIdx - 1];
    if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(pa) || !Number.isFinite(pb)) {
      return false;
    }
    return pa >= pb && a < b;
  }

  public cross(key: string, barIdx: number, a: number, b: number): boolean {
    return (
      this.crossover(`${key}:xo`, barIdx, a, b) ||
      this.crossunder(`${key}:xu`, barIdx, a, b)
    );
  }

  public rising(key: string, barIdx: number, src: number, len: number): boolean {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n || !Number.isFinite(src)) return false;
    for (let i = barIdx - n; i < barIdx; i++) {
      if (!Number.isFinite(arr[i]) || arr[i] >= src) return false;
    }
    return true;
  }

  public falling(key: string, barIdx: number, src: number, len: number): boolean {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n || !Number.isFinite(src)) return false;
    for (let i = barIdx - n; i < barIdx; i++) {
      if (!Number.isFinite(arr[i]) || arr[i] <= src) return false;
    }
    return true;
  }

  public cum(key: string, src: number): number {
    const prev = this.scalarStates.get(key) ?? 0;
    const next = prev + (Number.isFinite(src) ? src : 0);
    this.scalarStates.set(key, next);
    return next;
  }

  public fixnan(key: string, src: number): number {
    if (Number.isFinite(src)) {
      this.scalarStates.set(key, src);
      return src;
    }
    return this.scalarStates.get(key) ?? NaN;
  }

  public barssince(key: string, cond: boolean): number {
    if (cond) {
      this.scalarStates.set(key, 0);
      return 0;
    }
    const prev = this.scalarStates.get(key);
    if (prev === undefined) return NaN;
    const next = prev + 1;
    this.scalarStates.set(key, next);
    return next;
  }

  public valuewhen(key: string, cond: boolean, src: number, occurrence = 0): number {
    let buf = this.buffers.get(key);
    if (!buf) {
      buf = { values: [] };
      this.buffers.set(key, buf);
    }
    if (cond) {
      buf.values.push(src);
    }
    const occ = Math.max(0, Math.floor(occurrence));
    const idx = buf.values.length - 1 - occ;
    return idx >= 0 ? buf.values[idx] : NaN;
  }

  public median(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    const slice: number[] = [];
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      if (!Number.isFinite(arr[i])) return NaN;
      slice.push(arr[i]);
    }
    slice.sort((a, b) => a - b);
    const mid = Math.floor(slice.length / 2);
    return slice.length % 2 === 1 ? slice[mid] : (slice[mid - 1] + slice[mid]) / 2;
  }

  public percentrank(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n || !Number.isFinite(src)) return NaN;
    let count = 0;
    for (let i = barIdx - n; i < barIdx; i++) {
      if (!Number.isFinite(arr[i])) return NaN;
      if (arr[i] <= src) count++;
    }
    return (count / n) * 100;
  }

  public sum(key: string, barIdx: number, src: number, len: number): number {
    const arr = this.pushSeries(key, barIdx, src);
    const n = Math.max(1, Math.floor(len));
    if (barIdx < n - 1) return NaN;
    let total = 0;
    for (let i = barIdx - n + 1; i <= barIdx; i++) {
      if (!Number.isFinite(arr[i])) return NaN;
      total += arr[i];
    }
    return total;
  }
}

// ---------------- Math & String Helpers ----------------

export function callMathFunction(name: string, args: PineValue[]): PineValue {
  const nums = args.map((a) => toNum(a));
  switch (name) {
    case 'abs':
      return Number.isFinite(nums[0]) ? Math.abs(nums[0]) : null;
    case 'max': {
      const valid = nums.filter(Number.isFinite);
      return valid.length > 0 ? Math.max(...valid) : null;
    }
    case 'min': {
      const valid = nums.filter(Number.isFinite);
      return valid.length > 0 ? Math.min(...valid) : null;
    }
    case 'avg': {
      const valid = nums.filter(Number.isFinite);
      return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
    }
    case 'round': {
      if (!Number.isFinite(nums[0])) return null;
      if (Number.isFinite(nums[1])) {
        const p = Math.pow(10, Math.round(nums[1]));
        return Math.round(nums[0] * p) / p;
      }
      return Math.round(nums[0]);
    }
    case 'floor':
      return Number.isFinite(nums[0]) ? Math.floor(nums[0]) : null;
    case 'ceil':
      return Number.isFinite(nums[0]) ? Math.ceil(nums[0]) : null;
    case 'sqrt':
      return Number.isFinite(nums[0]) && nums[0] >= 0 ? Math.sqrt(nums[0]) : null;
    case 'pow':
      return Number.isFinite(nums[0]) && Number.isFinite(nums[1])
        ? Math.pow(nums[0], nums[1])
        : null;
    case 'log':
      return Number.isFinite(nums[0]) && nums[0] > 0 ? Math.log(nums[0]) : null;
    case 'log10':
      return Number.isFinite(nums[0]) && nums[0] > 0 ? Math.log10(nums[0]) : null;
    case 'exp':
      return Number.isFinite(nums[0]) ? Math.exp(nums[0]) : null;
    case 'sign':
      return Number.isFinite(nums[0]) ? Math.sign(nums[0]) : null;
    case 'sin':
      return Number.isFinite(nums[0]) ? Math.sin(nums[0]) : null;
    case 'cos':
      return Number.isFinite(nums[0]) ? Math.cos(nums[0]) : null;
    case 'tan':
      return Number.isFinite(nums[0]) ? Math.tan(nums[0]) : null;
    case 'asin':
      return Number.isFinite(nums[0]) ? Math.asin(nums[0]) : null;
    case 'acos':
      return Number.isFinite(nums[0]) ? Math.acos(nums[0]) : null;
    case 'atan':
      return Number.isFinite(nums[0]) ? Math.atan(nums[0]) : null;
    case 'todegrees':
      return Number.isFinite(nums[0]) ? (nums[0] * 180) / Math.PI : null;
    case 'toradians':
      return Number.isFinite(nums[0]) ? (nums[0] * Math.PI) / 180 : null;
    default:
      return null;
  }
}

export function callStrFunction(name: string, args: PineValue[]): PineValue {
  switch (name) {
    case 'tostring': {
      const v = args[0];
      if (isNa(v)) return 'NaN';
      if (typeof v === 'number') {
        const fmt = typeof args[1] === 'string' ? args[1] : undefined;
        if (fmt === '#.##' || fmt === '0.00') return v.toFixed(2);
        if (fmt === '#.#' || fmt === '0.0') return v.toFixed(1);
        if (fmt === '#.###') return v.toFixed(3);
        return String(Number(v.toFixed(4)));
      }
      return toStr(v);
    }
    case 'format': {
      const tmpl = toStr(args[0]);
      return tmpl.replace(/\{(\d+)\}/g, (_, idxStr) => {
        const idx = parseInt(idxStr, 10) + 1;
        return toStr(args[idx]);
      });
    }
    case 'length':
      return toStr(args[0]).length;
    case 'contains':
      return toStr(args[0]).includes(toStr(args[1]));
    case 'lower':
      return toStr(args[0]).toLowerCase();
    case 'upper':
      return toStr(args[0]).toUpperCase();
    case 'replace':
      return toStr(args[0]).replace(toStr(args[1]), toStr(args[2]));
    case 'replace_all':
      return toStr(args[0]).split(toStr(args[1])).join(toStr(args[2]));
    default:
      return '';
  }
}
