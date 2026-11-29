import { NextRequest, NextResponse } from 'next/server';

const TV_SEARCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json',
  Origin: 'https://www.tradingview.com',
  Referer: 'https://www.tradingview.com/',
};

function mapExchangeToCnbc(symbol: string, exchange: string, type: string): string {
  const ex = exchange.toUpperCase();
  const sym = symbol.toUpperCase();
  if (ex === 'NSE' || ex === 'BSE') return `${sym}-IN`;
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
  }
  return sym;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();
  const typeFilter = searchParams.get('type') || '';
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  // 1. Primary: TradingView Global Symbol Search v3 (100,000+ stocks, ETFs, India NSE/BSE, US NYSE/NASDAQ, Crypto, FX, Futures)
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const isIndiaFilter = typeFilter === 'india';
    const searchType =
      typeFilter === 'stocks' || isIndiaFilter
        ? 'stock'
        : typeFilter === 'crypto'
        ? 'crypto'
        : typeFilter === 'forex'
        ? 'forex'
        : typeFilter === 'indices'
        ? 'index'
        : 'undefined';

    const exchangeParam = isIndiaFilter ? 'NSE' : '';
    const countryParam = isIndiaFilter ? 'IN' : 'US';

    const url = `https://symbol-search.tradingview.com/symbol_search/v3/?text=${encodeURIComponent(
      q
    )}&hl=0&exchange=${exchangeParam}&lang=en&search_type=${searchType}&domain=production&sort_by_country=${countryParam}`;

    const res = await fetch(url, {
      headers: TV_SEARCH_HEADERS,
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      const raw: Array<Record<string, unknown>> = Array.isArray(json?.symbols)
        ? json.symbols
        : [];
      if (raw.length > 0) {
        const seen = new Set<string>();
        const results = [];
        for (const item of raw) {
          const rawSym = String(item.symbol || '')
            .replace(/<\/?em>/g, '')
            .toUpperCase();
          const exchange = String(item.exchange || 'MARKET').toUpperCase();
          const type = String(item.type || 'stock').toLowerCase();
          if (!rawSym) continue;

          // Disambiguate NSE tickers with .NS suffix so they never collide with US tickers
          const symbol =
            exchange === 'NSE' || exchange === 'BSE'
              ? `${rawSym}.NS`
              : type === 'crypto' && rawSym.endsWith('USDT')
              ? rawSym.replace(/USDT$/, 'USD')
              : rawSym;

          if (seen.has(symbol)) continue;
          seen.add(symbol);

          const category =
            type === 'crypto' || type === 'spot'
              ? 'crypto'
              : type === 'forex'
              ? 'forex'
              : type === 'index'
              ? 'indices'
              : type === 'futures' || type === 'cfd'
              ? 'commodities'
              : 'stocks';

          const binanceSymbol =
            category === 'crypto' && (exchange === 'BINANCE' || rawSym.endsWith('USDT'))
              ? rawSym.endsWith('USDT')
                ? rawSym
                : `${rawSym.replace(/USD$/, '')}USDT`
              : undefined;

          results.push({
            symbol,
            name: String(item.description || rawSym).replace(/<\/?em>/g, ''),
            exchange,
            category,
            sector: `${String(item.currency_code || 'USD')} · ${type.toUpperCase()}`,
            yahooSymbol: symbol,
            tvSymbol: `${exchange}:${rawSym}`,
            cnbcSymbol: mapExchangeToCnbc(rawSym, exchange, type),
            binanceSymbol,
            nasdaqAssetClass: type === 'fund' ? 'etf' : type === 'index' ? 'index' : 'stocks',
          });

          if (results.length >= 25) break;
        }
        return NextResponse.json({ results });
      }
    }
  } catch {
    clearTimeout(timer);
  }

  // 2. Fallback: Official Nasdaq Autocomplete
  try {
    const res = await fetch(
      `https://api.nasdaq.com/api/autocomplete/slookup/15?search=${encodeURIComponent(q)}`,
      { headers: TV_SEARCH_HEADERS, cache: 'no-store' }
    );
    if (res.ok) {
      const json = await res.json();
      const rows = Array.isArray(json?.data) ? json.data : [];
      const results = rows
        .filter((r: Record<string, unknown>) => typeof r.symbol === 'string')
        .map((r: Record<string, unknown>) => {
          const sym = String(r.symbol).toUpperCase();
          const exch = String(r.exchange || 'NASDAQ').replace('-GS', '').replace('-GM', '');
          return {
            symbol: sym,
            name: String(r.name || sym),
            exchange: exch,
            category: 'stocks',
            sector: String(r.industry || 'Equity'),
            yahooSymbol: sym,
            tvSymbol: `${exch.includes('NYSE') ? 'NYSE' : 'NASDAQ'}:${sym}`,
            cnbcSymbol: sym,
            nasdaqAssetClass: String(r.asset || '').toUpperCase() === 'ETF' ? 'etf' : 'stocks',
          };
        });
      return NextResponse.json({ results });
    }
  } catch {
    // ignore
  }

  return NextResponse.json({ results: [] });
}
