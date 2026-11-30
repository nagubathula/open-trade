import { NextRequest, NextResponse } from 'next/server';
import { AssetCategory } from '@/types/trading';

const TV_SEARCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json',
  Origin: 'https://www.tradingview.com',
  Referer: 'https://www.tradingview.com/',
};

const TV_LOGO_BASE = 'https://s3-symbol-logo.tradingview.com';

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export interface SearchContractItem {
  symbol: string;
  displaySymbol: string;
  name: string;
  description: string;
  exchange: string;
  tvSymbol: string;
  cnbcSymbol: string;
  typespecs: string[];
  sourceLogoUrl?: string;
}

export interface SearchSymbolItem {
  symbol: string;
  displaySymbol: string;
  symbolParts: HighlightSegment[];
  name: string;
  descriptionParts: HighlightSegment[];
  exchange: string;
  exchangePrefix: string;
  category: AssetCategory;
  rawType: string;
  typespecs: string[];
  typeBadge: string;
  sector: string;
  currencyCode: string;
  country?: string;
  yahooSymbol: string;
  tvSymbol: string;
  cnbcSymbol: string;
  binanceSymbol?: string;
  nasdaqAssetClass?: 'stocks' | 'etf' | 'index';
  logoUrl?: string;
  logoUrl2?: string;
  sourceLogoUrl?: string;
  contracts?: SearchContractItem[];
}

function stripEm(value: unknown): string {
  return String(value ?? '').replace(/<\/?em>/g, '');
}

function parseHighlightParts(raw: unknown): HighlightSegment[] {
  const input = String(raw ?? '');
  if (!input) return [];
  const parts: HighlightSegment[] = [];
  const regex = /<em>(.*?)<\/em>/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      parts.push({ text: input.slice(lastIdx, match.index), match: false });
    }
    if (match[1]) {
      parts.push({ text: match[1], match: true });
    }
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < input.length) {
    parts.push({ text: input.slice(lastIdx), match: false });
  }
  return parts;
}

function toLogoUrl(logoId: unknown): string | undefined {
  if (typeof logoId !== 'string' || !logoId.trim()) return undefined;
  const clean = logoId.trim().replace(/^\/+/, '').replace(/\.svg$/i, '');
  return `${TV_LOGO_BASE}/${clean}.svg`;
}

const FX_CNBC_MAP: Record<string, string> = {
  EURUSD: 'EUR=',
  GBPUSD: 'GBP=',
  USDJPY: 'JPY=',
  USDCHF: 'CHF=',
  AUDUSD: 'AUD=',
  USDCAD: 'CAD=',
  NZDUSD: 'NZD=',
  USDINR: 'INR=',
  USDCNY: 'CNY=',
  EURGBP: 'EURGBP=',
  EURJPY: 'EURJPY=',
  GBPJPY: 'GBPJPY=',
};

const COMMODITY_CNBC_MAP: Record<string, string> = {
  XAUUSD: '@GC.1',
  GOLD: '@GC.1',
  'GOLD1!': '@GC.1',
  'GC1!': '@GC.1',
  XAGUSD: '@SI.1',
  SILVER: '@SI.1',
  'SILVER1!': '@SI.1',
  'SI1!': '@SI.1',
  USOIL: '@CL.1',
  WTI: '@CL.1',
  'CL1!': '@CL.1',
  UKOIL: '@LCO.1',
  BRENT: '@LCO.1',
  NATGAS: '@NG.1',
  'NG1!': '@NG.1',
  COPPER: '@HG.1',
  'HG1!': '@HG.1',
  PLATINUM: '@PL.1',
  XPTUSD: '@PL.1',
};

function mapExchangeToCnbc(symbol: string, exchange: string, type: string): string {
  const ex = exchange.toUpperCase();
  const sym = symbol.toUpperCase();

  if (COMMODITY_CNBC_MAP[sym]) return COMMODITY_CNBC_MAP[sym];
  if (sym.startsWith('GOLD') && (type === 'futures' || type === 'commodity')) return '@GC.1';
  if (sym.startsWith('SILVER') && (type === 'futures' || type === 'commodity')) return '@SI.1';
  if (FX_CNBC_MAP[sym]) return FX_CNBC_MAP[sym];

  if (ex === 'NSE' || ex === 'BSE') {
    if (sym === 'NIFTY' || sym === 'CNX500') return '.NSEI';
    if (sym === 'BANKNIFTY') return '.NSEBANK';
    if (sym === 'SENSEX') return '.BSESN';
    return `${sym}-IN`;
  }
  if (ex === 'LSE') return `${sym}-GB`;
  if (ex === 'TSE' || ex === 'TYO') return `${sym}-JP`;
  if (ex === 'HKEX') return `${sym}-HK`;
  if (ex === 'XETR' || ex === 'FWB') return `${sym}-DE`;
  if (ex === 'TSX') return `${sym}-CA`;
  if (type === 'index') {
    if (sym === 'NIFTY' || sym === 'CNX500') return '.NSEI';
    if (sym === 'BANKNIFTY') return '.NSEBANK';
    if (sym === 'SENSEX') return '.BSESN';
    if (sym === 'SPX') return '.SPX';
    if (sym === 'NDX') return '.NDX';
    if (sym === 'DJI') return '.DJI';
    if (sym === 'VIX') return '.VIX';
    if (sym === 'DXY') return '.DXY';
  }
  if (type === 'forex' && sym.length === 6) {
    if (sym.endsWith('USD')) return `${sym.slice(0, 3)}=`;
    if (sym.startsWith('USD')) return `${sym.slice(3)}=`;
  }
  return sym;
}

function mapTvTypeToCategory(type: string, typespecs: string[]): AssetCategory {
  const t = type.toLowerCase();
  const specs = new Set(typespecs.map((s) => s.toLowerCase()));
  if (t === 'crypto' || t === 'spot' || specs.has('crypto')) {
    if (t === 'commodity') return 'commodities';
    return 'crypto';
  }
  if (t === 'forex') return 'forex';
  if (t === 'index') return 'indices';
  if (t === 'commodity') return 'commodities';
  if (t === 'futures') return 'futures';
  if (t === 'fund' || specs.has('etf')) return 'funds';
  if (t === 'bond') return 'bonds';
  if (t === 'economic') return 'economy';
  if (t === 'option') return 'options';
  if (t === 'cfd') return 'commodities';
  return 'stocks';
}

function buildTypeBadge(type: string, typespecs: string[]): string {
  const parts: string[] = [];
  const cleanType = type.trim().toUpperCase();
  if (cleanType) parts.push(cleanType);
  for (const spec of typespecs) {
    const cleanSpec = spec.trim().toUpperCase();
    if (cleanSpec && !parts.includes(cleanSpec) && cleanSpec !== 'COMMON') {
      parts.push(cleanSpec);
    }
  }
  return parts.slice(0, 3).join(' ');
}

function mapCategoryToTvSearchType(typeFilter: string): string {
  switch (typeFilter.toLowerCase()) {
    case 'stocks':
    case 'india':
      return 'stocks';
    case 'funds':
      return 'funds';
    case 'futures':
      return 'futures';
    case 'forex':
      return 'forex';
    case 'crypto':
      return 'crypto';
    case 'indices':
      return 'index';
    case 'bonds':
      return 'bond';
    case 'economy':
      return 'economic';
    case 'options':
      return 'options';
    default:
      return 'undefined';
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();
  const typeFilter = (searchParams.get('type') || 'all').trim().toLowerCase();
  const exchangeFilter = (searchParams.get('exchange') || '').trim().toUpperCase();
  const startRaw = parseInt(searchParams.get('start') || '0', 10);
  const start = Number.isFinite(startRaw) && startRaw >= 0 ? startRaw : 0;
  const countryParamRaw = (searchParams.get('country') || 'IN').trim().toUpperCase();
  const countryParam = /^[A-Z]{2}$/.test(countryParamRaw) ? countryParamRaw : 'US';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const isIndiaFilter = typeFilter === 'india';
    const searchType = mapCategoryToTvSearchType(typeFilter);
    const exchangeParam = isIndiaFilter ? 'NSE' : exchangeFilter;
    const sortByCountry = isIndiaFilter ? 'IN' : countryParam;

    const params = new URLSearchParams({
      text: q,
      hl: q ? '1' : '0',
      exchange: exchangeParam,
      lang: 'en',
      search_type: searchType,
      domain: 'production',
      sort_by_country: sortByCountry,
    });
    if (start > 0) {
      params.set('start', String(start));
    }

    const url = `https://symbol-search.tradingview.com/symbol_search/v3/?${params.toString()}`;

    const res = await fetch(url, {
      headers: TV_SEARCH_HEADERS,
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        symbols?: Array<Record<string, unknown>>;
        symbols_remaining?: number;
      };
      const raw = Array.isArray(json?.symbols) ? json.symbols : [];
      const symbolsRemaining =
        typeof json?.symbols_remaining === 'number' && Number.isFinite(json.symbols_remaining)
          ? json.symbols_remaining
          : 0;

      const seen = new Set<string>();
      const results: SearchSymbolItem[] = [];

      for (const item of raw) {
        const rawSymClean = stripEm(item.symbol).trim();
        const rawSymUpper = rawSymClean.toUpperCase();
        if (!rawSymUpper) continue;

        const displayExchange = String(item.exchange || 'MARKET').trim();
        const exchangeUpper = displayExchange.toUpperCase();
        const rawPrefix = String(item.prefix || item.source_id || exchangeUpper)
          .trim()
          .toUpperCase()
          .replace(/\s+/g, '');
        const rawType = String(item.type || 'stock').toLowerCase();
        const typespecs = Array.isArray(item.typespecs)
          ? item.typespecs.map((s) => String(s))
          : [];
        const currencyCode = String(item.currency_code || 'USD').toUpperCase();
        const country = typeof item.country === 'string' ? item.country.toUpperCase() : undefined;

        const logoObj =
          item.logo && typeof item.logo === 'object'
            ? (item.logo as Record<string, unknown>)
            : null;
        const logoUrl = toLogoUrl(logoObj?.logoid || item.logoid || item['base-currency-logoid']);
        const logoUrl2 =
          logoObj?.style === 'pair'
            ? toLogoUrl(logoObj.logoid2 || item['currency-logoid'])
            : undefined;
        const sourceLogoUrl = toLogoUrl(item.source_logoid);

        // Parse futures contracts (e.g., MCX GOLD +8 -> GOLD1!, GOLD2!, GOLDZ2026, ...)
        const rawContracts = Array.isArray(item.contracts)
          ? (item.contracts as Array<Record<string, unknown>>)
          : [];
        const contracts: SearchContractItem[] | undefined =
          rawContracts.length > 0
            ? rawContracts
                .map((c) => {
                  const cSym = stripEm(c.symbol).trim().toUpperCase();
                  if (!cSym) return null;
                  const cDesc = stripEm(c.description || '').trim();
                  const cSpecs = Array.isArray(c.typespecs)
                    ? c.typespecs.map((s) => String(s))
                    : [];
                  const cTvSym = `${rawPrefix}:${cSym}`;
                  const itemDescClean = stripEm(item.description || rawSymClean).trim();
                  return {
                    symbol: cTvSym,
                    displaySymbol: cSym,
                    name: cDesc ? `${itemDescClean} (${cDesc})` : `${itemDescClean} (${cSym})`,
                    description: cDesc || (cSpecs.includes('continuous') ? 'Continuous Contract' : cSym),
                    exchange: displayExchange,
                    tvSymbol: cTvSym,
                    cnbcSymbol: mapExchangeToCnbc(cSym, rawPrefix, rawType),
                    typespecs: cSpecs,
                    sourceLogoUrl: toLogoUrl(c.source_logoid) || sourceLogoUrl,
                  } as SearchContractItem;
                })
                .filter((c): c is SearchContractItem => c !== null)
            : undefined;

        // Primary tvSymbol: for futures with contracts, point to the continuous front-month contract (e.g. MCX:GOLD1!)
        const primaryTicker =
          contracts && contracts.length > 0 ? contracts[0].displaySymbol : rawSymUpper;
        const tvSymbol = `${rawPrefix}:${primaryTicker}`;

        // Deduplicate ONLY by exact exchange-prefixed tvSymbol so all providers (ICE, TVC, MCX, OANDA, Vantage, etc.) appear!
        if (seen.has(tvSymbol)) continue;
        seen.add(tvSymbol);

        const category = mapTvTypeToCategory(rawType, typespecs);
        const typeBadge = buildTypeBadge(rawType, typespecs);

        const binanceSymbol =
          (rawPrefix === 'BINANCE' || rawPrefix === 'BINANCEUS') &&
          (category === 'crypto' || rawType === 'spot' || rawType === 'crypto') &&
          !rawSymUpper.includes('.P')
            ? rawSymUpper
            : undefined;

        const yahooSymbol =
          exchangeUpper === 'NSE'
            ? `${rawSymUpper}.NS`
            : exchangeUpper === 'BSE'
            ? `${rawSymUpper}.BO`
            : rawSymUpper;

        const cleanDesc = stripEm(item.description || rawSymClean).trim();

        results.push({
          symbol: tvSymbol,
          displaySymbol: rawSymUpper,
          symbolParts: parseHighlightParts(item.symbol),
          name: cleanDesc || rawSymUpper,
          descriptionParts: parseHighlightParts(item.description || rawSymClean),
          exchange: displayExchange,
          exchangePrefix: rawPrefix,
          category,
          rawType,
          typespecs,
          typeBadge,
          sector: `${currencyCode} · ${typeBadge || rawType.toUpperCase()}`,
          currencyCode,
          country,
          yahooSymbol,
          tvSymbol,
          cnbcSymbol: mapExchangeToCnbc(primaryTicker, rawPrefix, rawType),
          binanceSymbol,
          nasdaqAssetClass:
            rawType === 'fund' ? 'etf' : rawType === 'index' ? 'index' : 'stocks',
          logoUrl,
          logoUrl2,
          sourceLogoUrl,
          contracts,
        });
      }

      return NextResponse.json({
        results,
        symbolsRemaining,
        nextStart: start + raw.length,
        hasMore: symbolsRemaining > 0 && raw.length > 0,
      });
    }
  } catch {
    clearTimeout(timer);
  }

  // Fallback: Official Nasdaq Autocomplete (when query is present and TradingView search fails)
  if (q && start === 0) {
    try {
      const res = await fetch(
        `https://api.nasdaq.com/api/autocomplete/slookup/25?search=${encodeURIComponent(q)}`,
        { headers: TV_SEARCH_HEADERS, cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? json.data : [];
        const results: SearchSymbolItem[] = rows
          .filter((r: Record<string, unknown>) => typeof r.symbol === 'string')
          .map((r: Record<string, unknown>) => {
            const sym = String(r.symbol).toUpperCase();
            const exch = String(r.exchange || 'NASDAQ').replace('-GS', '').replace('-GM', '');
            const prefix = exch.includes('NYSE') ? 'NYSE' : 'NASDAQ';
            const isEtf = String(r.asset || '').toUpperCase() === 'ETF';
            const tvSymbol = `${prefix}:${sym}`;
            return {
              symbol: tvSymbol,
              displaySymbol: sym,
              symbolParts: [{ text: sym, match: false }],
              name: String(r.name || sym),
              descriptionParts: [{ text: String(r.name || sym), match: false }],
              exchange: exch,
              exchangePrefix: prefix,
              category: isEtf ? 'funds' : 'stocks',
              rawType: isEtf ? 'fund' : 'stock',
              typespecs: isEtf ? ['etf'] : [],
              typeBadge: isEtf ? 'FUND ETF' : 'STOCK',
              sector: String(r.industry || 'Equity'),
              currencyCode: 'USD',
              yahooSymbol: sym,
              tvSymbol,
              cnbcSymbol: sym,
              nasdaqAssetClass: isEtf ? 'etf' : 'stocks',
            };
          });
        return NextResponse.json({
          results,
          symbolsRemaining: 0,
          nextStart: results.length,
          hasMore: false,
        });
      }
    } catch {
      // ignore
    }
  }

  return NextResponse.json({
    results: [],
    symbolsRemaining: 0,
    nextStart: start,
    hasMore: false,
  });
}
