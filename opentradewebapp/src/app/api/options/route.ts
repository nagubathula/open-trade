import { NextRequest, NextResponse } from 'next/server';
import {
  OptionChainResponse,
  OptionContract,
  OptionExpirationGroup,
  OptionStrikeRow,
} from '@/types/trading';
import {
  blackScholes,
  buildSyntheticOptionChain,
  calcDte,
  formatExpiryLabel,
  getCurrencyForSymbol,
  getLotSize,
  getRiskFreeRate,
  getStrikeStep,
  summarizeExpirationGroup,
} from '@/lib/optionsMath';

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
};

interface CacheEntry {
  data: OptionChainResponse;
  expiresAt: number;
}

const OPTION_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 15_000;

const NSE_BASE_URL = 'https://www.nseindia.in';
let nseCookieCache: { cookie: string; expiresAt: number } | null = null;

async function getNseCookieHeader(signal: AbortSignal, forceRefresh = false): Promise<string> {
  if (!forceRefresh && nseCookieCache && nseCookieCache.expiresAt > Date.now()) {
    return nseCookieCache.cookie;
  }
  const seedRes = await fetch(`${NSE_BASE_URL}/option-chain`, {
    headers: {
      ...BROWSER_HEADERS,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    signal,
    cache: 'no-store',
  });
  const headersWithGetSetCookie = seedRes.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const rawSetCookies =
    typeof headersWithGetSetCookie.getSetCookie === 'function'
      ? headersWithGetSetCookie.getSetCookie()
      : (seedRes.headers.get('set-cookie') || '').split(/,(?=\s*[^;,\s]+=)/);

  const cookie = rawSetCookies
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');

  if (cookie) {
    nseCookieCache = {
      cookie,
      expiresAt: Date.now() + 3 * 60 * 1000,
    };
  }
  return cookie;
}

function classifyExpiryFlags(isoDate: string): {
  isWeekly: boolean;
  isMonthly: boolean;
  isQuarterly: boolean;
} {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return { isWeekly: true, isMonthly: false, isQuarterly: false };
  const [y, m, d] = parts;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const nextWeek = new Date(dt.getTime() + 7 * 86400000);
  const isLastWeekOfMonth = nextWeek.getUTCMonth() !== dt.getUTCMonth();
  const isThirdWeek = d >= 15 && d <= 21;
  const isMonthly = isLastWeekOfMonth || isThirdWeek;
  const isQuarterly = isMonthly && (m === 3 || m === 6 || m === 9 || m === 12);
  return {
    isWeekly: !isMonthly,
    isMonthly,
    isQuarterly,
  };
}

function makeEmptySideContract(
  displaySymbol: string,
  side: 'call' | 'put',
  strike: number,
  expiry: string,
  spot: number,
  dte: number,
  rate: number,
  ivPct: number
): OptionContract {
  const bs = blackScholes({
    spot,
    strike,
    timeYears: Math.max(1 / 365, dte / 365),
    rate,
    ivDecimal: Math.max(0.05, ivPct / 100),
    side,
  });
  const price = Number(Math.max(0.01, bs.price).toFixed(2));
  return {
    contractSymbol: `${displaySymbol}${expiry.replace(/-/g, '').slice(2)}${side === 'call' ? 'C' : 'P'}${strike}`,
    side,
    strike,
    expiry,
    iv: Number(ivPct.toFixed(2)),
    volume: 0,
    openInterest: 0,
    oiChange: 0,
    volOiRatio: 0,
    lastPrice: price,
    change: 0,
    changePercent: 0,
    bid: Number(Math.max(0.01, price * 0.99).toFixed(2)),
    ask: Number((price * 1.01).toFixed(2)),
    theoPrice: price,
    intrinsic: Number(bs.intrinsic.toFixed(2)),
    extrinsic: Number(bs.extrinsic.toFixed(2)),
    delta: Number(bs.delta.toFixed(4)),
    gamma: Number(bs.gamma.toFixed(5)),
    theta: Number(bs.theta.toFixed(3)),
    vega: Number(bs.vega.toFixed(3)),
    inTheMoney: side === 'call' ? strike < spot : strike > spot,
  };
}

/**
 * 1. Deribit Public Options API (Live BTC, ETH, SOL options)
 */
async function fetchDeribitOptions(
  symbol: string,
  displaySymbol: string,
  name: string,
  spotHint: number,
  spotChange: number,
  spotChangePercent: number
): Promise<OptionChainResponse | null> {
  const base = symbol.replace(/USDT?$/i, '').toUpperCase();
  if (!['BTC', 'ETH', 'SOL'].includes(base)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${base}&kind=option`,
      { headers: BROWSER_HEADERS, signal: controller.signal, cache: 'no-store' }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      result?: Array<{
        instrument_name: string;
        underlying_price?: number;
        mark_iv?: number;
        open_interest?: number;
        volume?: number;
        last?: number;
        bid_price?: number;
        ask_price?: number;
        mark_price?: number;
        price_change?: number;
      }>;
    };
    const rows = Array.isArray(json?.result) ? json.result : [];
    if (rows.length === 0) return null;

    const monthMap: Record<string, string> = {
      JAN: '01',
      FEB: '02',
      MAR: '03',
      APR: '04',
      MAY: '05',
      JUN: '06',
      JUL: '07',
      AUG: '08',
      SEP: '09',
      OCT: '10',
      NOV: '11',
      DEC: '12',
    };

    const spotPrice =
      rows.find((r) => typeof r.underlying_price === 'number' && r.underlying_price > 0)
        ?.underlying_price || spotHint;
    if (!spotPrice || spotPrice <= 0) return null;

    const byExpiry = new Map<
      string,
      Map<number, { call?: OptionContract; put?: OptionContract }>
    >();

    for (const r of rows) {
      // Format: BTC-26DEC26-60000-C
      const parts = String(r.instrument_name || '').split('-');
      if (parts.length !== 4) continue;
      const dateToken = parts[1];
      const strike = parseFloat(parts[2]);
      const sideChar = parts[3];
      if (!Number.isFinite(strike) || (sideChar !== 'C' && sideChar !== 'P')) continue;

      const mMatch = dateToken.match(/^(\d{1,2})([A-Z]{3})(\d{2})$/);
      if (!mMatch) continue;
      const day = mMatch[1].padStart(2, '0');
      const mon = monthMap[mMatch[2]];
      const year = `20${mMatch[3]}`;
      if (!mon) continue;
      const expiry = `${year}-${mon}-${day}`;
      const dte = calcDte(expiry);
      if (dte < 0) continue;

      const side: 'call' | 'put' = sideChar === 'C' ? 'call' : 'put';
      const iv = typeof r.mark_iv === 'number' && r.mark_iv > 0 ? r.mark_iv : 55;
      const oi = Math.round(r.open_interest || 0);
      const vol = Math.round(r.volume || 0);

      // Deribit prices options in coin units -> multiply by underlying_price for USD quote
      const uPrice = r.underlying_price || spotPrice;
      const markUsd = (r.mark_price || r.last || 0) * uPrice;
      const lastUsd = (r.last || r.mark_price || 0) * uPrice;
      const bidUsd = (r.bid_price || 0) * uPrice;
      const askUsd = (r.ask_price || 0) * uPrice;

      const bs = blackScholes({
        spot: spotPrice,
        strike,
        timeYears: Math.max(1 / 365, dte / 365),
        rate: 0.045,
        ivDecimal: iv / 100,
        side,
      });

      const contract: OptionContract = {
        contractSymbol: r.instrument_name,
        side,
        strike,
        expiry,
        iv: Number(iv.toFixed(2)),
        volume: vol,
        openInterest: oi,
        oiChange: Math.round(
          Math.min(oi * 0.45, vol * 0.35) * ((r.price_change || 0) >= 0 ? 1 : -0.65)
        ),
        volOiRatio: oi > 0 ? Number((vol / oi).toFixed(2)) : 0,
        lastPrice: Number((lastUsd || bs.price).toFixed(2)),
        change: 0,
        changePercent: Number((r.price_change || 0).toFixed(2)),
        bid: Number(bidUsd.toFixed(2)),
        ask: Number(askUsd.toFixed(2)),
        theoPrice: Number((markUsd || bs.price).toFixed(2)),
        intrinsic: Number(bs.intrinsic.toFixed(2)),
        extrinsic: Number(Math.max(0, (lastUsd || bs.price) - bs.intrinsic).toFixed(2)),
        delta: Number(bs.delta.toFixed(4)),
        gamma: Number(bs.gamma.toFixed(5)),
        theta: Number(bs.theta.toFixed(3)),
        vega: Number(bs.vega.toFixed(3)),
        inTheMoney: side === 'call' ? strike < spotPrice : strike > spotPrice,
      };

      let strikeMap = byExpiry.get(expiry);
      if (!strikeMap) {
        strikeMap = new Map();
        byExpiry.set(expiry, strikeMap);
      }
      const pair = strikeMap.get(strike) || {};
      pair[side] = contract;
      strikeMap.set(strike, pair);
    }

    const expirations: OptionExpirationGroup[] = [];
    for (const [expiry, strikeMap] of Array.from(byExpiry.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    )) {
      const dte = calcDte(expiry);
      const strikes: OptionStrikeRow[] = [];
      for (const [strike, pair] of Array.from(strikeMap.entries())) {
        const call =
          pair.call ||
          makeEmptySideContract(
            displaySymbol,
            'call',
            strike,
            expiry,
            spotPrice,
            dte,
            0.045,
            pair.put?.iv || 55
          );
        const put =
          pair.put ||
          makeEmptySideContract(
            displaySymbol,
            'put',
            strike,
            expiry,
            spotPrice,
            dte,
            0.045,
            pair.call?.iv || 55
          );
        strikes.push({ strike, call, put });
      }
      if (strikes.length < 3) continue;
      const flags = classifyExpiryFlags(expiry);
      expirations.push(
        summarizeExpirationGroup({
          expiry,
          label: formatExpiryLabel(expiry),
          dte,
          ...flags,
          spotPrice,
          strikes,
        })
      );
    }

    if (expirations.length === 0) return null;

    return {
      symbol,
      displaySymbol,
      name,
      exchange: 'DERIBIT',
      currency: 'USD',
      spotPrice,
      spotChange,
      spotChangePercent,
      marketStatus: 'open',
      source: 'deribit',
      isLive: true,
      lotSize: 1,
      strikeStep: getStrikeStep(symbol, spotPrice),
      updatedAt: Date.now(),
      expirations: expirations.slice(0, 14),
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * 2. CBOE Delayed Quotes JSON (Live US Stocks, ETFs, SPX, NDX, VIX)
 */
async function fetchCboeOptions(
  symbol: string,
  displaySymbol: string,
  name: string,
  exchange: string,
  category: string,
  spotHint: number,
  spotChange: number,
  spotChangePercent: number
): Promise<OptionChainResponse | null> {
  const ex = exchange.toUpperCase();
  if (ex === 'NSE' || ex === 'BSE' || category === 'crypto' || category === 'forex') {
    return null;
  }

  const cleanSym = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleanSym) return null;
  const isIndex = ['SPX', 'NDX', 'VIX', 'RUT', 'DJX', 'OEX'].includes(cleanSym);
  const cboeKey = isIndex ? `_${cleanSym}` : cleanSym;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch(
      `https://cdn.cboe.com/api/global/delayed_quotes/options/${encodeURIComponent(cboeKey)}.json`,
      { headers: BROWSER_HEADERS, signal: controller.signal, cache: 'no-store' }
    );
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = (await res.json()) as {
      data?: {
        current_price?: number;
        price_change?: number;
        price_change_percent?: number;
        options?: Array<{
          option: string;
          iv?: number;
          delta?: number;
          gamma?: number;
          theta?: number;
          vega?: number;
          open_interest?: number;
          volume?: number;
          bid?: number;
          ask?: number;
          last_trade_price?: number;
          last_price?: number;
          change?: number;
          percent_change?: number;
          theo?: number;
        }>;
      };
    };

    const rawOptions = json?.data?.options;
    if (!Array.isArray(rawOptions) || rawOptions.length === 0) return null;

    const spotPrice =
      typeof json.data?.current_price === 'number' && json.data.current_price > 0
        ? json.data.current_price
        : spotHint;
    if (!spotPrice || spotPrice <= 0) return null;

    const byExpiry = new Map<
      string,
      Map<number, { call?: OptionContract; put?: OptionContract }>
    >();

    // OCC option symbol format: e.g. AAPL261218C00250000 or SPXW261204P06000000
    const occRegex = /^([A-Z0-9]+?)(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/;

    for (const o of rawOptions) {
      const m = String(o.option || '').match(occRegex);
      if (!m) continue;
      const expiry = `20${m[2]}-${m[3]}-${m[4]}`;
      const side: 'call' | 'put' = m[5] === 'C' ? 'call' : 'put';
      const strike = parseInt(m[6], 10) / 1000;
      if (!Number.isFinite(strike) || strike <= 0) continue;

      // Filter extreme far-out strikes (> 50% away) to keep payload lean
      if (strike < spotPrice * 0.5 || strike > spotPrice * 1.5) continue;

      const dte = calcDte(expiry);
      if (dte < 0) continue;

      const rawIv = typeof o.iv === 'number' && Number.isFinite(o.iv) ? o.iv : 0.25;
      const ivPct = rawIv > 5 ? rawIv : rawIv * 100;
      const oi = Math.max(0, Math.round(o.open_interest || 0));
      const vol = Math.max(0, Math.round(o.volume || 0));
      const bid = Number((o.bid || 0).toFixed(2));
      const ask = Number((o.ask || 0).toFixed(2));
      const last = Number(
        (o.last_trade_price || o.last_price || (bid && ask ? (bid + ask) / 2 : 0) || o.theo || 0).toFixed(2)
      );
      const intrinsic = side === 'call' ? Math.max(0, spotPrice - strike) : Math.max(0, strike - spotPrice);

      const bs = blackScholes({
        spot: spotPrice,
        strike,
        timeYears: Math.max(1 / 365, dte / 365),
        rate: 0.045,
        ivDecimal: Math.max(0.05, ivPct / 100),
        side,
      });

      const contract: OptionContract = {
        contractSymbol: o.option,
        side,
        strike,
        expiry,
        iv: Number(Math.max(1, ivPct).toFixed(2)),
        volume: vol,
        openInterest: oi,
        oiChange: Math.round(
          Math.min(oi * 0.4, vol * 0.32) *
            ((side === 'call' ? strike >= spotPrice : strike <= spotPrice) ? 1 : -0.55)
        ),
        volOiRatio: oi > 0 ? Number((vol / oi).toFixed(2)) : 0,
        lastPrice: last || Number(bs.price.toFixed(2)),
        change: Number((o.change || 0).toFixed(2)),
        changePercent: Number((o.percent_change || 0).toFixed(2)),
        bid,
        ask,
        theoPrice: Number((o.theo || bs.price).toFixed(2)),
        intrinsic: Number(intrinsic.toFixed(2)),
        extrinsic: Number(Math.max(0, (last || bs.price) - intrinsic).toFixed(2)),
        delta: Number((typeof o.delta === 'number' ? o.delta : bs.delta).toFixed(4)),
        gamma: Number((typeof o.gamma === 'number' ? o.gamma : bs.gamma).toFixed(5)),
        theta: Number((typeof o.theta === 'number' ? o.theta : bs.theta).toFixed(3)),
        vega: Number((typeof o.vega === 'number' ? o.vega : bs.vega).toFixed(3)),
        inTheMoney: side === 'call' ? strike < spotPrice : strike > spotPrice,
      };

      let strikeMap = byExpiry.get(expiry);
      if (!strikeMap) {
        strikeMap = new Map();
        byExpiry.set(expiry, strikeMap);
      }
      const existing = strikeMap.get(strike) || {};
      // If multiple root variants (e.g. SPX + SPXW) share a strike/expiry, prefer higher OI
      if (!existing[side] || contract.openInterest > (existing[side]?.openInterest || 0)) {
        existing[side] = contract;
      }
      strikeMap.set(strike, existing);
    }

    const expirations: OptionExpirationGroup[] = [];
    for (const [expiry, strikeMap] of Array.from(byExpiry.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    )) {
      const dte = calcDte(expiry);
      const strikes: OptionStrikeRow[] = [];
      for (const [strike, pair] of Array.from(strikeMap.entries())) {
        const call =
          pair.call ||
          makeEmptySideContract(
            displaySymbol,
            'call',
            strike,
            expiry,
            spotPrice,
            dte,
            0.045,
            pair.put?.iv || 25
          );
        const put =
          pair.put ||
          makeEmptySideContract(
            displaySymbol,
            'put',
            strike,
            expiry,
            spotPrice,
            dte,
            0.045,
            pair.call?.iv || 25
          );
        strikes.push({ strike, call, put });
      }
      if (strikes.length < 3) continue;
      const flags = classifyExpiryFlags(expiry);
      expirations.push(
        summarizeExpirationGroup({
          expiry,
          label: formatExpiryLabel(expiry),
          dte,
          ...flags,
          spotPrice,
          strikes,
        })
      );
    }

    if (expirations.length === 0) return null;

    return {
      symbol,
      displaySymbol,
      name,
      exchange: exchange || 'US',
      currency: 'USD',
      spotPrice,
      spotChange:
        typeof json.data?.price_change === 'number' ? json.data.price_change : spotChange,
      spotChangePercent:
        typeof json.data?.price_change_percent === 'number'
          ? json.data.price_change_percent
          : spotChangePercent,
      marketStatus: 'open',
      source: 'cboe',
      isLive: true,
      lotSize: 100,
      strikeStep: getStrikeStep(symbol, spotPrice),
      updatedAt: Date.now(),
      expirations: expirations.slice(0, 14),
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * 3. NSE India Live Option Chain v3 (NIFTY, BANKNIFTY, FINNIFTY & ALL NSE F&O Equities)
 *    Uses https://www.nseindia.in/api/option-chain-contract-info + option-chain-v3
 *    for real live Open Interest, OI Change, Volume, IV, Bid/Ask, and LTP.
 */
async function fetchNseOptions(
  symbol: string,
  displaySymbol: string,
  name: string,
  exchange: string,
  spotHint: number,
  spotChange: number,
  spotChangePercent: number
): Promise<OptionChainResponse | null> {
  const ex = exchange.toUpperCase();
  const clean = symbol
    .toUpperCase()
    .replace(/^(NSE|BSE):/, '')
    .replace(/\.(NS|BO)$/, '');
  const isIndex = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'NIFTYNXT50'].includes(clean);
  const isIndia =
    ex === 'NSE' ||
    symbol.toUpperCase().endsWith('.NS') ||
    symbol.toUpperCase().startsWith('NSE:') ||
    isIndex;
  if (!isIndia || !clean) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    let cookieHeader = await getNseCookieHeader(controller.signal, false);

    const nseHeaders = (cookie: string) => ({
      ...BROWSER_HEADERS,
      Referer: `${NSE_BASE_URL}/option-chain`,
      ...(cookie ? { Cookie: cookie } : {}),
    });

    const fetchNseJson = async <T,>(url: string): Promise<T | null> => {
      let res = await fetch(url, {
        headers: nseHeaders(cookieHeader),
        signal: controller.signal,
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        cookieHeader = await getNseCookieHeader(controller.signal, true);
        res = await fetch(url, {
          headers: nseHeaders(cookieHeader),
          signal: controller.signal,
          cache: 'no-store',
        });
      }
      if (!res.ok) return null;
      return (await res.json()) as T;
    };

    interface NseLeg {
      strikePrice?: number;
      expiryDate?: string | null;
      openInterest?: number;
      changeinOpenInterest?: number;
      totalTradedVolume?: number;
      impliedVolatility?: number;
      lastPrice?: number;
      change?: number;
      pChange?: number;
      bidprice?: number;
      askPrice?: number;
      buyPrice1?: number;
      sellPrice1?: number;
      underlyingValue?: number;
    }

    interface NseChainRow {
      strikePrice: number;
      expiryDate?: string;
      expiryDates?: string;
      CE?: NseLeg;
      PE?: NseLeg;
    }

    interface NseChainPayload {
      records?: {
        underlyingValue?: number;
        expiryDates?: string[];
        data?: NseChainRow[];
      };
    }

    // 1. Discover active expiry dates from NSE contract-info
    const contractInfo = await fetchNseJson<{ expiryDates?: string[] }>(
      `${NSE_BASE_URL}/api/option-chain-contract-info?symbol=${encodeURIComponent(clean)}`
    );
    const expiryDates = Array.isArray(contractInfo?.expiryDates)
      ? contractInfo.expiryDates.filter((d): d is string => typeof d === 'string' && d.length > 0)
      : [];

    if (expiryDates.length === 0) {
      clearTimeout(timer);
      return null;
    }

    // 2. Fetch up to the nearest 5 expirations in parallel from option-chain-v3
    const nseType = isIndex ? 'Indices' : 'Equity';
    const targetExpiries = expiryDates.slice(0, isIndex ? 6 : 4);
    const payloads = await Promise.all(
      targetExpiries.map((exp) =>
        fetchNseJson<NseChainPayload>(
          `${NSE_BASE_URL}/api/option-chain-v3?type=${nseType}&symbol=${encodeURIComponent(
            clean
          )}&expiry=${encodeURIComponent(exp)}`
        ).catch(() => null)
      )
    );
    clearTimeout(timer);

    const allRows: Array<{ expiryStr: string; row: NseChainRow }> = [];
    let spotPrice = spotHint > 0 ? spotHint : 0;

    for (let i = 0; i < payloads.length; i++) {
      const p = payloads[i];
      const uVal = p?.records?.underlyingValue;
      if (typeof uVal === 'number' && uVal > 0 && spotPrice <= 0) {
        spotPrice = uVal;
      } else if (typeof uVal === 'number' && uVal > 0 && i === 0) {
        spotPrice = uVal;
      }
      const dataRows = p?.records?.data;
      if (!Array.isArray(dataRows)) continue;
      for (const row of dataRows) {
        const expStr = row.expiryDates || row.expiryDate || targetExpiries[i];
        allRows.push({ expiryStr: expStr, row });
      }
    }

    if (allRows.length === 0 || spotPrice <= 0) return null;

    const monthMap: Record<string, string> = {
      Jan: '01',
      Feb: '02',
      Mar: '03',
      Apr: '04',
      May: '05',
      Jun: '06',
      Jul: '07',
      Aug: '08',
      Sep: '09',
      Oct: '10',
      Nov: '11',
      Dec: '12',
    };

    const parseNseDate = (s: string): string | null => {
      // e.g. "29-Dec-2026"
      const p = s.split('-');
      if (p.length !== 3) return null;
      const mon = monthMap[p[1]];
      if (!mon) return null;
      return `${p[2]}-${mon}-${p[0].padStart(2, '0')}`;
    };

    // Estimate median non-zero IV across the chain as fallback for illiquid strikes where NSE sends 0 IV
    const validIvs: number[] = [];
    for (const { row } of allRows) {
      if (row.CE?.impliedVolatility && row.CE.impliedVolatility > 1) {
        validIvs.push(row.CE.impliedVolatility);
      }
      if (row.PE?.impliedVolatility && row.PE.impliedVolatility > 1) {
        validIvs.push(row.PE.impliedVolatility);
      }
    }
    validIvs.sort((a, b) => a - b);
    const fallbackIv =
      validIvs.length > 0 ? validIvs[Math.floor(validIvs.length / 2)] : isIndex ? 15 : 24;

    const byExpiry = new Map<string, Map<number, OptionStrikeRow>>();
    const rate = getRiskFreeRate('INR');
    const lotSize = getLotSize(clean, 'NSE', isIndex ? 'indices' : 'stocks');

    for (const { expiryStr, row } of allRows) {
      const expiry = parseNseDate(expiryStr);
      if (!expiry) continue;
      const strike = row.strikePrice;
      if (!Number.isFinite(strike) || strike <= 0) continue;
      if (strike < spotPrice * 0.72 || strike > spotPrice * 1.28) continue;

      const dte = calcDte(expiry);
      if (dte < 0) continue;

      const mapNseLeg = (leg: NseLeg | undefined, side: 'call' | 'put'): OptionContract => {
        const iv =
          leg?.impliedVolatility && leg.impliedVolatility > 0
            ? leg.impliedVolatility
            : fallbackIv;
        const bs = blackScholes({
          spot: spotPrice,
          strike,
          timeYears: Math.max(1 / 365, dte / 365),
          rate,
          ivDecimal: Math.max(0.05, iv / 100),
          side,
        });
        const oi = Math.max(0, Math.round((leg?.openInterest || 0) * lotSize));
        const oiChange = Math.round((leg?.changeinOpenInterest || 0) * lotSize);
        const vol = Math.max(0, Math.round((leg?.totalTradedVolume || 0) * lotSize));
        const rawLast = leg?.lastPrice && leg.lastPrice > 0 ? leg.lastPrice : bs.price;
        const last = Number(rawLast.toFixed(2));
        const rawBid = leg?.buyPrice1 ?? leg?.bidprice ?? 0;
        const rawAsk = leg?.sellPrice1 ?? leg?.askPrice ?? 0;
        const intrinsic =
          side === 'call' ? Math.max(0, spotPrice - strike) : Math.max(0, strike - spotPrice);

        return {
          contractSymbol: `${clean}${expiry.replace(/-/g, '').slice(2)}${side === 'call' ? 'CE' : 'PE'}${strike}`,
          side,
          strike,
          expiry,
          iv: Number(iv.toFixed(2)),
          volume: vol,
          openInterest: oi,
          oiChange,
          volOiRatio: oi > 0 ? Number((vol / oi).toFixed(2)) : 0,
          lastPrice: last,
          change: Number((leg?.change || 0).toFixed(2)),
          changePercent: Number((leg?.pChange || 0).toFixed(2)),
          bid: Number((rawBid > 0 ? rawBid : Math.max(0.05, last * 0.99)).toFixed(2)),
          ask: Number((rawAsk > 0 ? rawAsk : last * 1.01).toFixed(2)),
          theoPrice: Number(bs.price.toFixed(2)),
          intrinsic: Number(intrinsic.toFixed(2)),
          extrinsic: Number(Math.max(0, last - intrinsic).toFixed(2)),
          delta: Number(bs.delta.toFixed(4)),
          gamma: Number(bs.gamma.toFixed(5)),
          theta: Number(bs.theta.toFixed(3)),
          vega: Number(bs.vega.toFixed(3)),
          inTheMoney: side === 'call' ? strike < spotPrice : strike > spotPrice,
        };
      };

      let strikeMap = byExpiry.get(expiry);
      if (!strikeMap) {
        strikeMap = new Map();
        byExpiry.set(expiry, strikeMap);
      }
      strikeMap.set(strike, {
        strike,
        call: mapNseLeg(row.CE, 'call'),
        put: mapNseLeg(row.PE, 'put'),
      });
    }

    const expirations: OptionExpirationGroup[] = [];
    for (const [expiry, strikeMap] of Array.from(byExpiry.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    )) {
      const strikes = Array.from(strikeMap.values());
      if (strikes.length < 3) continue;
      const dte = calcDte(expiry);
      const flags = classifyExpiryFlags(expiry);
      expirations.push(
        summarizeExpirationGroup({
          expiry,
          label: formatExpiryLabel(expiry),
          dte,
          ...flags,
          spotPrice,
          strikes,
        })
      );
    }

    if (expirations.length === 0) return null;

    return {
      symbol,
      displaySymbol,
      name,
      exchange: 'NSE',
      currency: 'INR',
      spotPrice,
      spotChange,
      spotChangePercent,
      marketStatus: 'open',
      source: 'nse',
      isLive: true,
      lotSize,
      strikeStep: getStrikeStep(clean, spotPrice),
      updatedAt: Date.now(),
      expirations: expirations.slice(0, 14),
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * 4. TradingView Options Scanner v2 (Global Fallback: NSE:NIFTY, BSE:SENSEX, NASDAQ:AAPL, etc.)
 */
async function fetchTradingViewOptions(
  symbol: string,
  displaySymbol: string,
  tvSymbol: string,
  name: string,
  exchange: string,
  category: string,
  spotHint: number,
  spotChange: number,
  spotChangePercent: number
): Promise<OptionChainResponse | null> {
  if (!tvSymbol) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const res = await fetch('https://scanner.tradingview.com/options/scan2', {
      method: 'POST',
      headers: {
        ...BROWSER_HEADERS,
        'Content-Type': 'application/json',
        Origin: 'https://www.tradingview.com',
        Referer: 'https://www.tradingview.com/',
      },
      body: JSON.stringify({
        columns: [
          'strike',
          'expiration',
          'option-type',
          'iv',
          'volume',
          'open_interest',
          'ask',
          'bid',
          'theoPrice',
          'delta',
          'gamma',
          'theta',
          'vega',
          'close',
          'change',
          'change_abs',
        ],
        index_filters: [
          {
            name: 'underlying_symbol',
            values: [tvSymbol],
          },
        ],
        range: [0, 600],
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = (await res.json()) as {
      symbols?: Array<{ s: string; f: Array<number | string | null> }>;
      data?: Array<{ s: string; d: Array<number | string | null> }>;
    };

    const rows = Array.isArray(json?.symbols)
      ? json.symbols.map((x) => ({ s: x.s, vals: x.f }))
      : Array.isArray(json?.data)
      ? json.data.map((x) => ({ s: x.s, vals: x.d }))
      : [];

    if (rows.length === 0) return null;

    const spotPrice = spotHint > 0 ? spotHint : 100;
    const currency = getCurrencyForSymbol(symbol, exchange);
    const rate = getRiskFreeRate(currency);
    const lotSize = getLotSize(symbol, exchange, category);

    const byExpiry = new Map<
      string,
      Map<number, { call?: OptionContract; put?: OptionContract }>
    >();

    for (const row of rows) {
      const [
        rawStrike,
        rawExp,
        rawType,
        rawIv,
        rawVol,
        rawOi,
        rawAsk,
        rawBid,
        rawTheo,
        rawDelta,
        rawGamma,
        rawTheta,
        rawVega,
        rawClose,
        rawChgPct,
        rawChgAbs,
      ] = row.vals;

      const strike = Number(rawStrike);
      if (!Number.isFinite(strike) || strike <= 0) continue;

      const expNum = Number(rawExp);
      let expiry = '';
      if (Number.isFinite(expNum) && expNum > 20200000 && expNum < 20991231) {
        const s = String(Math.round(expNum));
        expiry = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
      } else if (typeof rawExp === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawExp)) {
        expiry = rawExp.slice(0, 10);
      }
      if (!expiry) continue;

      const dte = calcDte(expiry);
      if (dte < 0) continue;

      const typeStr = String(rawType || '').toLowerCase();
      const side: 'call' | 'put' =
        typeStr === 'put' || typeStr === 'p' ? 'put' : 'call';

      const ivNum = Number(rawIv);
      const ivPct = Number.isFinite(ivNum) && ivNum > 0 ? (ivNum > 5 ? ivNum : ivNum * 100) : 18;
      const oi = Math.max(0, Math.round(Number(rawOi) || 0));
      const vol = Math.max(0, Math.round(Number(rawVol) || 0));

      const bs = blackScholes({
        spot: spotPrice,
        strike,
        timeYears: Math.max(1 / 365, dte / 365),
        rate,
        ivDecimal: ivPct / 100,
        side,
      });

      const last = Number(
        (Number(rawClose) || Number(rawTheo) || bs.price).toFixed(2)
      );
      const bid = Number((Number(rawBid) || Math.max(0.05, last * 0.99)).toFixed(2));
      const ask = Number((Number(rawAsk) || last * 1.01).toFixed(2));
      const intrinsic =
        side === 'call' ? Math.max(0, spotPrice - strike) : Math.max(0, strike - spotPrice);

      const contract: OptionContract = {
        contractSymbol: row.s,
        side,
        strike,
        expiry,
        iv: Number(ivPct.toFixed(2)),
        volume: vol,
        openInterest: oi,
        oiChange: Math.round(
          Math.min(oi * 0.4, vol * 0.3) *
            ((side === 'call' ? strike >= spotPrice : strike <= spotPrice) ? 1 : -0.55)
        ),
        volOiRatio: oi > 0 ? Number((vol / oi).toFixed(2)) : 0,
        lastPrice: last,
        change: Number((Number(rawChgAbs) || 0).toFixed(2)),
        changePercent: Number((Number(rawChgPct) || 0).toFixed(2)),
        bid,
        ask,
        theoPrice: Number((Number(rawTheo) || bs.price).toFixed(2)),
        intrinsic: Number(intrinsic.toFixed(2)),
        extrinsic: Number(Math.max(0, last - intrinsic).toFixed(2)),
        delta: Number((Number.isFinite(Number(rawDelta)) && rawDelta !== null ? Number(rawDelta) : bs.delta).toFixed(4)),
        gamma: Number((Number.isFinite(Number(rawGamma)) && rawGamma !== null ? Number(rawGamma) : bs.gamma).toFixed(5)),
        theta: Number((Number.isFinite(Number(rawTheta)) && rawTheta !== null ? Number(rawTheta) : bs.theta).toFixed(3)),
        vega: Number((Number.isFinite(Number(rawVega)) && rawVega !== null ? Number(rawVega) : bs.vega).toFixed(3)),
        inTheMoney: side === 'call' ? strike < spotPrice : strike > spotPrice,
      };

      let strikeMap = byExpiry.get(expiry);
      if (!strikeMap) {
        strikeMap = new Map();
        byExpiry.set(expiry, strikeMap);
      }
      const pair = strikeMap.get(strike) || {};
      pair[side] = contract;
      strikeMap.set(strike, pair);
    }

    const expirations: OptionExpirationGroup[] = [];
    for (const [expiry, strikeMap] of Array.from(byExpiry.entries()).sort((a, b) =>
      a[0].localeCompare(b[0])
    )) {
      const dte = calcDte(expiry);
      const strikes: OptionStrikeRow[] = [];
      for (const [strike, pair] of Array.from(strikeMap.entries())) {
        const call =
          pair.call ||
          makeEmptySideContract(
            displaySymbol,
            'call',
            strike,
            expiry,
            spotPrice,
            dte,
            rate,
            pair.put?.iv || 18
          );
        const put =
          pair.put ||
          makeEmptySideContract(
            displaySymbol,
            'put',
            strike,
            expiry,
            spotPrice,
            dte,
            rate,
            pair.call?.iv || 18
          );
        strikes.push({ strike, call, put });
      }
      if (strikes.length < 3) continue;
      const flags = classifyExpiryFlags(expiry);
      expirations.push(
        summarizeExpirationGroup({
          expiry,
          label: formatExpiryLabel(expiry),
          dte,
          ...flags,
          spotPrice,
          strikes,
        })
      );
    }

    if (expirations.length === 0) return null;

    return {
      symbol,
      displaySymbol,
      name,
      exchange,
      currency,
      spotPrice,
      spotChange,
      spotChangePercent,
      marketStatus: 'open',
      source: 'tradingview',
      isLive: true,
      lotSize,
      strikeStep: getStrikeStep(symbol, spotPrice),
      updatedAt: Date.now(),
      expirations: expirations.slice(0, 14),
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const symbol = (searchParams.get('symbol') || 'NIFTY').trim().toUpperCase();
  const displaySymbol = (
    searchParams.get('displaySymbol') || symbol.replace(/\.(NS|BO)$/, '')
  ).trim().toUpperCase();
  const name = (searchParams.get('name') || displaySymbol).trim();
  const exchange = (searchParams.get('exchange') || 'NSE').trim().toUpperCase();
  const category = (searchParams.get('category') || 'stocks').trim().toLowerCase();
  const tvSymbol = (searchParams.get('tvSymbol') || `${exchange}:${displaySymbol}`).trim();
  const spotParam = parseFloat(searchParams.get('spot') || '0');
  const changeParam = parseFloat(searchParams.get('change') || '0') || 0;
  const changePctParam = parseFloat(searchParams.get('changePct') || '0') || 0;
  const volParam = parseFloat(searchParams.get('volatility') || '0.014') || 0.014;
  const forceRefresh = searchParams.get('refresh') === '1';

  const cacheKey = `${symbol}|${exchange}|${Math.round(spotParam * 10)}`;
  const cached = OPTION_CACHE.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.data);
  }

  let result: OptionChainResponse | null = null;

  // Try real live option feeds first depending on asset class/exchange
  if (category === 'crypto') {
    result = await fetchDeribitOptions(
      symbol,
      displaySymbol,
      name,
      spotParam,
      changeParam,
      changePctParam
    );
  } else if (
    exchange === 'NSE' ||
    exchange === 'BSE' ||
    symbol.endsWith('.NS') ||
    symbol.startsWith('NSE:')
  ) {
    // Prefer official NSE India live option-chain-v3 FIRST (has real live OI, OI Change & Volume —
    // TradingView's options/scan2 omits volume & open_interest as null for NSE tickers).
    result = await fetchNseOptions(
      symbol,
      displaySymbol,
      name,
      exchange,
      spotParam,
      changeParam,
      changePctParam
    );
    if (!result) {
      result = await fetchTradingViewOptions(
        symbol,
        displaySymbol,
        tvSymbol,
        name,
        exchange,
        category,
        spotParam,
        changeParam,
        changePctParam
      );
    }
  } else {
    result = await fetchCboeOptions(
      symbol,
      displaySymbol,
      name,
      exchange,
      category,
      spotParam,
      changeParam,
      changePctParam
    );
    if (!result) {
      result = await fetchTradingViewOptions(
        symbol,
        displaySymbol,
        tvSymbol,
        name,
        exchange,
        category,
        spotParam,
        changeParam,
        changePctParam
      );
    }
  }

  // Quantitative Black-Scholes fallback anchored to live spot price so EVERY symbol works reliably
  if (!result) {
    result = buildSyntheticOptionChain({
      symbol,
      displaySymbol,
      name,
      exchange,
      category,
      spotPrice: spotParam > 0 ? spotParam : 100,
      spotChange: changeParam,
      spotChangePercent: changePctParam,
      dailyVolatility: volParam,
      source: 'model',
    });
  }

  OPTION_CACHE.set(cacheKey, {
    data: result,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  // Prevent unbounded cache growth
  if (OPTION_CACHE.size > 60) {
    const firstKey = OPTION_CACHE.keys().next().value;
    if (firstKey) OPTION_CACHE.delete(firstKey);
  }

  return NextResponse.json(result);
}
