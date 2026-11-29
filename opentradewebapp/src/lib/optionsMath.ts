import {
  OptionChainResponse,
  OptionContract,
  OptionExpirationGroup,
  OptionStrategyLeg,
  OptionStrikeRow,
} from '@/types/trading';

const SQRT_2PI = Math.sqrt(2 * Math.PI);

/**
 * Standard normal probability density function
 */
export function normPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

/**
 * Standard normal cumulative distribution function (Abramowitz & Stegun 7.1.26)
 */
export function normCDF(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * absX);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-absX * absX);
  return 0.5 * (1 + sign * erf);
}

export interface BSResult {
  price: number;
  delta: number;
  gamma: number;
  theta: number; // per calendar day
  vega: number; // per 1% IV change
  intrinsic: number;
  extrinsic: number;
}

export function blackScholes(params: {
  spot: number;
  strike: number;
  timeYears: number;
  rate: number;
  ivDecimal: number;
  side: 'call' | 'put';
}): BSResult {
  const { spot, strike, rate, side } = params;
  const S = Math.max(1e-6, spot);
  const K = Math.max(1e-6, strike);
  const T = Math.max(1 / 3650, params.timeYears); // floor at ~2.4 hours to prevent division by 0
  const sigma = Math.max(0.02, Math.min(4.0, params.ivDecimal));

  const intrinsic = side === 'call' ? Math.max(0, S - K) : Math.max(0, K - S);
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (rate + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const df = Math.exp(-rate * T);

  const nd1 = normCDF(d1);
  const nd2 = normCDF(d2);
  const pdfD1 = normPDF(d1);

  let price: number;
  let delta: number;
  let thetaAnnual: number;

  if (side === 'call') {
    price = S * nd1 - K * df * nd2;
    delta = nd1;
    thetaAnnual = -(S * pdfD1 * sigma) / (2 * sqrtT) - rate * K * df * nd2;
  } else {
    price = K * df * (1 - nd2) - S * (1 - nd1);
    delta = nd1 - 1;
    thetaAnnual = -(S * pdfD1 * sigma) / (2 * sqrtT) + rate * K * df * (1 - nd2);
  }

  price = Math.max(intrinsic, price);
  const gamma = pdfD1 / (S * sigma * sqrtT);
  const vega = (S * pdfD1 * sqrtT) / 100;
  const theta = thetaAnnual / 365;

  return {
    price,
    delta,
    gamma,
    theta,
    vega,
    intrinsic,
    extrinsic: Math.max(0, price - intrinsic),
  };
}

export function getStrikeStep(symbol: string, spot: number): number {
  const sym = symbol.toUpperCase().replace(/\.(NS|BO)$/, '');
  if (sym === 'NIFTY' || sym === 'FINNIFTY') return 50;
  if (sym === 'BANKNIFTY' || sym === 'SENSEX') return 100;
  if (sym === 'MIDCPNIFTY') return 25;
  if (sym === 'SPX') return 25;
  if (sym === 'NDX') return 50;
  if (sym === 'BTCUSD' || sym === 'BTC') return 1000;
  if (sym === 'ETHUSD' || sym === 'ETH') return 50;
  if (sym === 'SOLUSD' || sym === 'SOL') return 5;

  if (spot >= 50000) return 500;
  if (spot >= 20000) return 100;
  if (spot >= 5000) return 50;
  if (spot >= 1500) return 20;
  if (spot >= 500) return 10;
  if (spot >= 150) return 5;
  if (spot >= 50) return 2.5;
  if (spot >= 15) return 1;
  if (spot >= 5) return 0.5;
  if (spot >= 1) return 0.1;
  return 0.01;
}

export function getLotSize(symbol: string, exchange: string, category: string): number {
  const sym = symbol.toUpperCase().replace(/\.(NS|BO)$/, '');
  if (sym === 'NIFTY') return 75;
  if (sym === 'BANKNIFTY') return 30;
  if (sym === 'SENSEX') return 20;
  if (sym === 'FINNIFTY') return 65;
  if (exchange === 'NSE' || exchange === 'BSE') return 500;
  if (category === 'crypto') return 1;
  if (category === 'forex') return 10000;
  return 100;
}

export function getCurrencyForSymbol(symbol: string, exchange: string): string {
  const ex = exchange.toUpperCase();
  const sym = symbol.toUpperCase();
  if (ex === 'NSE' || ex === 'BSE' || sym.endsWith('.NS') || sym.endsWith('.BO')) return 'INR';
  return 'USD';
}

export function getRiskFreeRate(currency: string): number {
  return currency === 'INR' ? 0.065 : 0.045;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatExpiryLabel(isoDate: string, nowDate = new Date()): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  const mName = MONTHS[(month || 1) - 1] || 'Jan';
  if (year === nowDate.getUTCFullYear()) {
    return `${mName} ${day}`;
  }
  return `${mName} ${day}, ${year}`;
}

export function calcDte(isoDate: string, nowDate = new Date()): number {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return 1;
  const target = Date.UTC(parts[0], parts[1] - 1, parts[2], 15, 30, 0);
  const nowUtc = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate(),
    0,
    0,
    0
  );
  return Math.max(0, Math.round((target - nowUtc) / 86400000));
}

function toIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function lastWeekdayOfMonth(year: number, month0: number, weekday: number): Date {
  const d = new Date(Date.UTC(year, month0 + 1, 0));
  while (d.getUTCDay() !== weekday) {
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return d;
}

function thirdFridayOfMonth(year: number, month0: number): Date {
  const d = new Date(Date.UTC(year, month0, 1));
  const diff = (5 - d.getUTCDay() + 7) % 7;
  d.setUTCDate(1 + diff + 14);
  return d;
}

export interface GeneratedExpirySpec {
  expiry: string;
  label: string;
  dte: number;
  isWeekly: boolean;
  isMonthly: boolean;
  isQuarterly: boolean;
}

export function generateExpirationSchedule(
  exchange: string,
  category: string,
  nowDate = new Date()
): GeneratedExpirySpec[] {
  const isIndia = exchange.toUpperCase() === 'NSE' || exchange.toUpperCase() === 'BSE';
  const targetWeekday = isIndia ? 2 : 5; // Tuesday for NSE NIFTY weekly, Friday for US/Crypto
  const seen = new Set<string>();
  const specs: GeneratedExpirySpec[] = [];

  const addSpec = (d: Date, isWeekly: boolean, isMonthly: boolean) => {
    const iso = toIsoDate(d);
    const dte = calcDte(iso, nowDate);
    if (dte < 0 || seen.has(iso)) return;
    seen.add(iso);
    const m = d.getUTCMonth();
    const isQuarterly = isMonthly && (m === 2 || m === 5 || m === 8 || m === 11);
    specs.push({
      expiry: iso,
      label: formatExpiryLabel(iso, nowDate),
      dte,
      isWeekly,
      isMonthly,
      isQuarterly,
    });
  };

  // Next 5 weekly expirations
  const cursor = new Date(
    Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate())
  );
  let daysUntil = (targetWeekday - cursor.getUTCDay() + 7) % 7;
  if (daysUntil === 0) daysUntil = 2; // avoid 0 DTE if late in day
  cursor.setUTCDate(cursor.getUTCDate() + daysUntil);

  for (let w = 0; w < 5; w++) {
    const d = new Date(cursor.getTime());
    d.setUTCDate(d.getUTCDate() + w * 7);
    const isLastOfMonth =
      new Date(d.getTime() + 7 * 86400000).getUTCMonth() !== d.getUTCMonth();
    addSpec(d, !isLastOfMonth, isLastOfMonth);
  }

  // Monthly & Quarterly expirations out ~13 months
  const startYear = nowDate.getUTCFullYear();
  const startMonth = nowDate.getUTCMonth();
  for (let offset = 1; offset <= 13; offset++) {
    const totalM = startMonth + offset;
    const y = startYear + Math.floor(totalM / 12);
    const m0 = totalM % 12;
    // After 4 months ahead, keep only quarterly expirations (Mar, Jun, Sep, Dec) like TradingView
    if (offset > 4 && m0 !== 2 && m0 !== 5 && m0 !== 8 && m0 !== 11) continue;
    const d = isIndia
      ? lastWeekdayOfMonth(y, m0, 2)
      : category === 'crypto'
      ? lastWeekdayOfMonth(y, m0, 5)
      : thirdFridayOfMonth(y, m0);
    addSpec(d, false, true);
  }

  return specs.sort((a, b) => a.dte - b.dte).slice(0, 12);
}

/**
 * Deterministic PRNG (Mulberry32) seeded by symbol + expiry + strike so numbers stay stable between re-renders
 */
function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeMaxPain(strikes: OptionStrikeRow[]): number {
  if (strikes.length === 0) return 0;
  let bestStrike = strikes[0].strike;
  let minPayout = Infinity;

  for (const candidate of strikes) {
    const testPrice = candidate.strike;
    let payout = 0;
    for (const row of strikes) {
      if (testPrice > row.strike) {
        payout += (testPrice - row.strike) * row.call.openInterest;
      } else if (testPrice < row.strike) {
        payout += (row.strike - testPrice) * row.put.openInterest;
      }
    }
    if (payout < minPayout) {
      minPayout = payout;
      bestStrike = testPrice;
    }
  }
  return bestStrike;
}

export function summarizeExpirationGroup(params: {
  expiry: string;
  label: string;
  dte: number;
  isWeekly: boolean;
  isMonthly: boolean;
  isQuarterly: boolean;
  spotPrice: number;
  strikes: OptionStrikeRow[];
}): OptionExpirationGroup {
  const { expiry, label, dte, isWeekly, isMonthly, isQuarterly, spotPrice, strikes } = params;
  const sorted = [...strikes].sort((a, b) => a.strike - b.strike);

  let maxCallOi = 1;
  let maxPutOi = 1;
  let totalCallOi = 0;
  let totalPutOi = 0;
  let totalCallVolume = 0;
  let totalPutVolume = 0;

  let closestRow = sorted[0];
  let closestDist = Infinity;

  for (const row of sorted) {
    if (row.call.openInterest > maxCallOi) maxCallOi = row.call.openInterest;
    if (row.put.openInterest > maxPutOi) maxPutOi = row.put.openInterest;
    totalCallOi += row.call.openInterest;
    totalPutOi += row.put.openInterest;
    totalCallVolume += row.call.volume;
    totalPutVolume += row.put.volume;

    const dist = Math.abs(row.strike - spotPrice);
    if (dist < closestDist) {
      closestDist = dist;
      closestRow = row;
    }
  }

  const atmIv = closestRow
    ? Number((((closestRow.call.iv + closestRow.put.iv) / 2) || 20).toFixed(2))
    : 20;

  const tYears = Math.max(1 / 365, dte / 365);
  const straddlePrice = closestRow
    ? closestRow.call.lastPrice + closestRow.put.lastPrice
    : spotPrice * (atmIv / 100) * Math.sqrt(tYears) * 0.8;
  const expectedMove =
    straddlePrice > 0
      ? straddlePrice * 0.85
      : spotPrice * (atmIv / 100) * Math.sqrt(tYears);

  return {
    expiry,
    label,
    dte,
    isWeekly,
    isMonthly,
    isQuarterly,
    atmIv,
    maxCallOi,
    maxPutOi,
    totalCallOi,
    totalPutOi,
    totalCallVolume,
    totalPutVolume,
    pcrOi: totalCallOi > 0 ? Number((totalPutOi / totalCallOi).toFixed(2)) : 1,
    pcrVol: totalCallVolume > 0 ? Number((totalPutVolume / totalCallVolume).toFixed(2)) : 1,
    maxPain: computeMaxPain(sorted),
    expectedMove: Number(expectedMove.toFixed(2)),
    strikes: sorted,
  };
}

export function buildSyntheticOptionChain(params: {
  symbol: string;
  displaySymbol: string;
  name: string;
  exchange: string;
  category: string;
  spotPrice: number;
  spotChange?: number;
  spotChangePercent?: number;
  dailyVolatility?: number;
  source?: OptionChainResponse['source'];
}): OptionChainResponse {
  const {
    symbol,
    displaySymbol,
    name,
    exchange,
    category,
    spotPrice,
    spotChange = 0,
    spotChangePercent = 0,
    dailyVolatility = 0.013,
    source = 'model',
  } = params;

  const S = Math.max(0.01, spotPrice);
  const currency = getCurrencyForSymbol(symbol, exchange);
  const rate = getRiskFreeRate(currency);
  const strikeStep = getStrikeStep(symbol, S);
  const lotSize = getLotSize(symbol, exchange, category);

  // Annualized base ATM IV (%) from daily volatility (sqrt(252) ~ 15.87)
  const baseAnnualIv = Math.max(
    10,
    Math.min(110, dailyVolatility * Math.sqrt(252) * 100 * (category === 'indices' ? 0.92 : 1.05))
  );

  // Center ATM strike rounded to strikeStep
  const atmStrike = Math.round(S / strikeStep) * strikeStep;
  const halfStrikes = 20; // ±20 strikes so all strike range filters (±4..±20, All) have full depth

  const schedule = generateExpirationSchedule(exchange, category);
  const isHighLiquidIndex =
    symbol === 'NIFTY' ||
    symbol === 'BANKNIFTY' ||
    symbol === 'SENSEX' ||
    symbol === 'SPY' ||
    symbol === 'QQQ' ||
    symbol === 'SPX';

  const baseOiScale = isHighLiquidIndex
    ? symbol === 'NIFTY'
      ? 9_500_000
      : 450_000
    : category === 'crypto'
    ? 4_200
    : 68_000;

  const expirations: OptionExpirationGroup[] = schedule.map((spec, expIdx) => {
    const timeYears = Math.max(1 / 365, (spec.dte + 0.35) / 365);
    // Term structure: near-term slightly lower or higher depending on symbol hash
    const termFactor = 0.94 + Math.min(0.22, Math.sqrt(spec.dte / 365) * 0.16);
    const expiryLiquidity = expIdx === 0 ? 1.0 : expIdx === 1 ? 0.68 : Math.max(0.18, 0.85 / (expIdx + 0.6));

    const strikes: OptionStrikeRow[] = [];

    for (let i = -halfStrikes; i <= halfStrikes; i++) {
      const strike = Number((atmStrike + i * strikeStep).toFixed(strikeStep < 1 ? 4 : 2));
      if (strike <= 0) continue;

      const rng = seededRand(hashString(`${symbol}|${spec.expiry}|${strike}`));
      const moneyness = Math.log(strike / S); // negative = strike < spot (ITM call, OTM put)
      // Realistic volatility smile + negative equity skew (puts trade at slightly higher IV)
      const skew = -0.35 * moneyness;
      const smile = 1.65 * moneyness * moneyness;
      const noise = (rng() - 0.5) * 0.45;
      const rawIvPct = Math.max(6, baseAnnualIv * termFactor * (1 + skew + smile) + noise);
      const callIvPct = Number(rawIvPct.toFixed(2));
      const putIvPct = Number(Math.max(6, rawIvPct + (moneyness < 0 ? 0.18 : 0.05)).toFixed(2));

      const callBS = blackScholes({
        spot: S,
        strike,
        timeYears,
        rate,
        ivDecimal: callIvPct / 100,
        side: 'call',
      });
      const putBS = blackScholes({
        spot: S,
        strike,
        timeYears,
        rate,
        ivDecimal: putIvPct / 100,
        side: 'put',
      });

      // Round strike bonus (e.g. 25,500, 25,800, 26,000 attract higher institutional OI)
      const isMajorRound = strike % (strikeStep * 2) === 0 ? 1.45 : 1.0;
      const isSuperRound = strike % (strikeStep * 10) === 0 ? 1.35 : 1.0;
      const distNorm = Math.abs(i) / 6;

      // Call OI concentrates slightly OTM above spot; Put OI concentrates slightly OTM below spot
      const callBell = Math.exp(-0.5 * Math.pow((i - 2.2) / 3.8, 2));
      const putBell = Math.exp(-0.5 * Math.pow((i + 2.2) / 3.8, 2));

      const callOi = Math.max(
        50,
        Math.round(baseOiScale * expiryLiquidity * isMajorRound * isSuperRound * (0.08 + callBell) * (0.45 + rng() * 0.95))
      );
      const putOi = Math.max(
        50,
        Math.round(baseOiScale * expiryLiquidity * isMajorRound * isSuperRound * (0.08 + putBell) * (0.45 + rng() * 0.95))
      );

      // Near-DTE volume/OI is much higher (especially on NIFTY / SPY weeklies)
      const volMultBase = isHighLiquidIndex && spec.dte <= 7 ? 14 : spec.dte <= 7 ? 3.5 : 0.85;
      const callVolMult = Math.max(0.12, volMultBase * Math.exp(-distNorm * 0.45) * (0.4 + rng() * 1.9));
      const putVolMult = Math.max(0.12, volMultBase * Math.exp(-distNorm * 0.45) * (0.4 + rng() * 2.1));

      const callVol = Math.max(10, Math.round(callOi * callVolMult));
      const putVol = Math.max(10, Math.round(putOi * putVolMult));

      const priceDec = S < 10 ? 4 : 2;
      const callLast = Number(Math.max(0.05, callBS.price).toFixed(priceDec));
      const putLast = Number(Math.max(0.05, putBS.price).toFixed(priceDec));

      const spreadPct = 0.006 + Math.min(0.04, distNorm * 0.008);
      const callSpread = Math.max(0.05, callLast * spreadPct);
      const putSpread = Math.max(0.05, putLast * spreadPct);

      // Synthetic daily change aligned with underlying change * delta
      const callChg = Number((spotChange * callBS.delta + (rng() - 0.5) * callLast * 0.02).toFixed(priceDec));
      const putChg = Number((spotChange * putBS.delta + (rng() - 0.5) * putLast * 0.02).toFixed(priceDec));

      // Realistic signed intraday Change in OI (+ buildup on OTM/ATM writers, occasional - unwinding on ITM)
      const callItmBias = strike < S ? -0.22 : 0.28;
      const putItmBias = strike > S ? -0.22 : 0.28;
      const spotBias = spotChange >= 0 ? -0.08 : 0.08;
      const callOiChange = Math.round(
        callOi * (callItmBias + spotBias + (rng() - 0.38) * 0.42)
      );
      const putOiChange = Math.round(
        putOi * (putItmBias - spotBias + (rng() - 0.38) * 0.42)
      );

      const expCompact = spec.expiry.replace(/-/g, '').slice(2);
      const callContract: OptionContract = {
        contractSymbol: `${displaySymbol}${expCompact}C${strike}`,
        side: 'call',
        strike,
        expiry: spec.expiry,
        iv: callIvPct,
        volume: callVol,
        openInterest: callOi,
        oiChange: callOiChange,
        volOiRatio: Number((callVol / Math.max(1, callOi)).toFixed(2)),
        lastPrice: callLast,
        change: callChg,
        changePercent: callLast > Math.abs(callChg) ? Number(((callChg / Math.max(0.05, callLast - callChg)) * 100).toFixed(2)) : 0,
        bid: Number(Math.max(0.01, callLast - callSpread / 2).toFixed(priceDec)),
        ask: Number((callLast + callSpread / 2).toFixed(priceDec)),
        theoPrice: Number(callBS.price.toFixed(priceDec)),
        intrinsic: Number(callBS.intrinsic.toFixed(priceDec)),
        extrinsic: Number(callBS.extrinsic.toFixed(priceDec)),
        delta: Number(callBS.delta.toFixed(4)),
        gamma: Number(callBS.gamma.toFixed(5)),
        theta: Number(callBS.theta.toFixed(3)),
        vega: Number(callBS.vega.toFixed(3)),
        inTheMoney: strike < S,
      };

      const putContract: OptionContract = {
        contractSymbol: `${displaySymbol}${expCompact}P${strike}`,
        side: 'put',
        strike,
        expiry: spec.expiry,
        iv: putIvPct,
        volume: putVol,
        openInterest: putOi,
        oiChange: putOiChange,
        volOiRatio: Number((putVol / Math.max(1, putOi)).toFixed(2)),
        lastPrice: putLast,
        change: putChg,
        changePercent: putLast > Math.abs(putChg) ? Number(((putChg / Math.max(0.05, putLast - putChg)) * 100).toFixed(2)) : 0,
        bid: Number(Math.max(0.01, putLast - putSpread / 2).toFixed(priceDec)),
        ask: Number((putLast + putSpread / 2).toFixed(priceDec)),
        theoPrice: Number(putBS.price.toFixed(priceDec)),
        intrinsic: Number(putBS.intrinsic.toFixed(priceDec)),
        extrinsic: Number(putBS.extrinsic.toFixed(priceDec)),
        delta: Number(putBS.delta.toFixed(4)),
        gamma: Number(putBS.gamma.toFixed(5)),
        theta: Number(putBS.theta.toFixed(3)),
        vega: Number(putBS.vega.toFixed(3)),
        inTheMoney: strike > S,
      };

      strikes.push({
        strike,
        call: callContract,
        put: putContract,
      });
    }

    return summarizeExpirationGroup({
      expiry: spec.expiry,
      label: spec.label,
      dte: spec.dte,
      isWeekly: spec.isWeekly,
      isMonthly: spec.isMonthly,
      isQuarterly: spec.isQuarterly,
      spotPrice: S,
      strikes,
    });
  });

  return {
    symbol,
    displaySymbol,
    name,
    exchange,
    currency,
    spotPrice: S,
    spotChange,
    spotChangePercent,
    marketStatus: category === 'crypto' ? 'open' : 'open',
    source,
    isLive: source !== 'model',
    lotSize,
    strikeStep,
    updatedAt: Date.now(),
    expirations,
  };
}

export interface StrategyPayoffSummary {
  points: { price: number; expiryPnl: number; todayPnl: number }[];
  maxProfit: number | 'Unlimited';
  maxLoss: number | 'Unlimited';
  breakevens: number[];
  netDebitCredit: number; // positive = debit paid, negative = credit received
  netDelta: number;
  netGamma: number;
  netTheta: number;
  netVega: number;
  probOfProfit: number; // 0-100
}

export function evaluateStrategyPayoff(
  legs: OptionStrategyLeg[],
  spotPrice: number,
  lotSize: number,
  currency: string
): StrategyPayoffSummary {
  if (legs.length === 0 || spotPrice <= 0) {
    return {
      points: [],
      maxProfit: 0,
      maxLoss: 0,
      breakevens: [],
      netDebitCredit: 0,
      netDelta: 0,
      netGamma: 0,
      netTheta: 0,
      netVega: 0,
      probOfProfit: 0,
    };
  }

  const rate = getRiskFreeRate(currency);
  const strikes = legs.map((l) => l.strike);
  const minStrike = Math.min(...strikes, spotPrice);
  const maxStrike = Math.max(...strikes, spotPrice);
  const span = Math.max(spotPrice * 0.14, (maxStrike - minStrike) * 1.45);
  const lowPrice = Math.max(spotPrice * 0.05, Math.min(minStrike, spotPrice) - span * 0.65);
  const highPrice = Math.max(maxStrike, spotPrice) + span * 0.65;

  const steps = 80;
  const stepSize = (highPrice - lowPrice) / steps;

  const minDte = Math.max(1, Math.min(...legs.map((l) => Math.max(1, l.dte))));
  const avgIv =
    legs.reduce((s, l) => s + (l.iv || 20), 0) / Math.max(1, legs.length) / 100;

  let netDebitCredit = 0;
  let netDelta = 0;
  let netGamma = 0;
  let netTheta = 0;
  let netVega = 0;

  for (const leg of legs) {
    const dir = leg.action === 'buy' ? 1 : -1;
    netDebitCredit += dir * leg.premium * leg.qty * lotSize;
    netDelta += dir * leg.delta * leg.qty;
    netGamma += dir * leg.gamma * leg.qty;
    netTheta += dir * leg.theta * leg.qty * lotSize;
    netVega += dir * leg.vega * leg.qty * lotSize;
  }

  const points: { price: number; expiryPnl: number; todayPnl: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = lowPrice + i * stepSize;
    let expiryPnl = 0;
    let todayPnl = 0;

    for (const leg of legs) {
      const dir = leg.action === 'buy' ? 1 : -1;
      const intrinsic =
        leg.side === 'call' ? Math.max(0, p - leg.strike) : Math.max(0, leg.strike - p);
      expiryPnl += dir * (intrinsic - leg.premium) * leg.qty * lotSize;

      const bs = blackScholes({
        spot: p,
        strike: leg.strike,
        timeYears: Math.max(1 / 365, leg.dte / 365),
        rate,
        ivDecimal: Math.max(0.05, leg.iv / 100),
        side: leg.side,
      });
      todayPnl += dir * (bs.price - leg.premium) * leg.qty * lotSize;
    }

    points.push({ price: p, expiryPnl, todayPnl });
  }

  // Detect breakevens where expiryPnl crosses 0
  const breakevens: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    if (
      (prev.expiryPnl <= 0 && curr.expiryPnl > 0) ||
      (prev.expiryPnl >= 0 && curr.expiryPnl < 0)
    ) {
      const ratio = Math.abs(prev.expiryPnl) / (Math.abs(prev.expiryPnl) + Math.abs(curr.expiryPnl));
      const be = prev.price + ratio * (curr.price - prev.price);
      breakevens.push(Number(be.toFixed(2)));
    }
  }

  // Check asymptotic slopes for Unlimited Profit / Loss
  let rightSlope = 0;
  let leftSlope = 0;
  for (const leg of legs) {
    const dir = leg.action === 'buy' ? 1 : -1;
    if (leg.side === 'call') rightSlope += dir * leg.qty;
    if (leg.side === 'put') leftSlope += dir * leg.qty;
  }

  const maxPnlSampled = Math.max(...points.map((pt) => pt.expiryPnl));
  const minPnlSampled = Math.min(...points.map((pt) => pt.expiryPnl));

  const maxProfit: number | 'Unlimited' = rightSlope > 0 ? 'Unlimited' : maxPnlSampled;
  const maxLoss: number | 'Unlimited' = rightSlope < 0 ? 'Unlimited' : minPnlSampled;

  // Approximate Probability of Profit via lognormal density over sampled points
  const sigmaT = Math.max(0.01, avgIv * Math.sqrt(minDte / 365));
  let totalWeight = 0;
  let profitWeight = 0;
  for (const pt of points) {
    const z = Math.log(pt.price / spotPrice) / sigmaT;
    const w = normPDF(z) / pt.price;
    totalWeight += w;
    if (pt.expiryPnl > 0) profitWeight += w;
  }
  const probOfProfit = totalWeight > 0 ? Math.round((profitWeight / totalWeight) * 100) : 50;

  return {
    points,
    maxProfit,
    maxLoss,
    breakevens,
    netDebitCredit,
    netDelta,
    netGamma,
    netTheta,
    netVega,
    probOfProfit,
  };
}
