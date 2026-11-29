import { NextRequest, NextResponse } from 'next/server';

export interface ScreenerStockRow {
  symbol: string;
  tvSymbol: string;
  cnbcSymbol: string;
  binanceSymbol?: string;
  name: string;
  exchange: string;
  market: 'us_stocks' | 'india_stocks' | 'etfs' | 'crypto';
  category: 'stocks' | 'crypto' | 'indices' | 'forex' | 'commodities';
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCap: number | null;
  peRatio: number | null;
  sector: string;
  recommend: number; // -1 to +1
  currency: string;
}

function formatRating(rec: number): string {
  if (rec >= 0.5) return 'Strong Buy';
  if (rec >= 0.1) return 'Buy';
  if (rec <= -0.5) return 'Strong Sell';
  if (rec <= -0.1) return 'Sell';
  return 'Neutral';
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const market = (searchParams.get('market') || 'us_stocks') as
    | 'us_stocks'
    | 'india_stocks'
    | 'etfs'
    | 'crypto';
  const sort = searchParams.get('sort') || 'market_cap';
  const q = (searchParams.get('q') || '').trim();
  const limit = Math.min(200, Math.max(20, Number(searchParams.get('limit') || '120')));

  // 1. Live Crypto Screener via Binance 24hr Ticker (Top 60 USDT pairs by quoteVolume)
  if (market === 'crypto') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch('https://api.binance.com/api/v3/ticker/24hr', {
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);
      if (!res.ok) return NextResponse.json({ rows: [], totalCount: 0 });
      const raw = (await res.json()) as Array<{
        symbol: string;
        lastPrice: string;
        priceChange: string;
        priceChangePercent: string;
        volume: string;
        quoteVolume: string;
      }>;

      const excluded = new Set(['USDCUSDT', 'FDUSDUSDT', 'TUSDUSDT', 'USDPUSDT', 'EURUSDT', 'USDEUSDT']);
      let items = raw
        .filter(
          (r) =>
            r.symbol.endsWith('USDT') &&
            !excluded.has(r.symbol) &&
            !r.symbol.includes('UPUSDT') &&
            !r.symbol.includes('DOWNUSDT') &&
            parseFloat(r.quoteVolume) > 5_000_000
        )
        .map((r) => {
          const base = r.symbol.replace(/USDT$/, '');
          const sym = `${base}USD`;
          const price = parseFloat(r.lastPrice);
          const change = parseFloat(r.priceChange);
          const changePercent = parseFloat(r.priceChangePercent);
          const qVol = parseFloat(r.quoteVolume);
          const rec = Math.max(-1, Math.min(1, changePercent / 6));
          return {
            symbol: sym,
            tvSymbol: `BINANCE:${r.symbol}`,
            cnbcSymbol: `${base}.CM=`,
            binanceSymbol: r.symbol,
            name: `${base} / U.S. Dollar`,
            exchange: 'BINANCE',
            market: 'crypto' as const,
            category: 'crypto' as const,
            price,
            change,
            changePercent,
            volume: qVol,
            marketCap: null,
            peRatio: null,
            sector: 'Cryptocurrency',
            recommend: rec,
            rating: formatRating(rec),
            currency: 'USD',
          };
        });

      if (q) {
        const ql = q.toLowerCase();
        items = items.filter(
          (i) => i.symbol.toLowerCase().includes(ql) || i.name.toLowerCase().includes(ql)
        );
      }

      if (sort === 'gainers') items.sort((a, b) => b.changePercent - a.changePercent);
      else if (sort === 'losers') items.sort((a, b) => a.changePercent - b.changePercent);
      else items.sort((a, b) => b.volume - a.volume);

      return NextResponse.json({
        rows: items.slice(0, limit),
        totalCount: items.length,
      });
    } catch {
      clearTimeout(timer);
      return NextResponse.json({ rows: [], totalCount: 0 });
    }
  }

  // 2. US Stocks, Indian NSE Stocks, and US ETFs via TradingView Scanner API
  const isIndia = market === 'india_stocks';
  const isETF = market === 'etfs';
  const endpoint = isIndia
    ? 'https://scanner.tradingview.com/india/scan'
    : 'https://scanner.tradingview.com/america/scan';

  const filters: Array<Record<string, unknown>> = [];
  if (isIndia) {
    filters.push({ left: 'exchange', operation: 'equal', right: 'NSE' });
    filters.push({ left: 'type', operation: 'equal', right: 'stock' });
  } else if (isETF) {
    filters.push({ left: 'type', operation: 'equal', right: 'fund' });
    filters.push({ left: 'subtype', operation: 'equal', right: 'etf' });
  } else {
    filters.push({ left: 'type', operation: 'in_range', right: ['stock', 'dr'] });
    filters.push({ left: 'exchange', operation: 'in_range', right: ['NASDAQ', 'NYSE', 'AMEX'] });
  }

  if (sort === 'gainers' || sort === 'losers') {
    filters.push({ left: 'volume', operation: 'greater', right: 500000 });
    filters.push({ left: 'close', operation: 'greater', right: 2 });
  }

  if (q) {
    filters.push({ left: 'name,description', operation: 'match', right: q });
  }

  const sortMap: Record<string, { sortBy: string; sortOrder: 'asc' | 'desc' }> = {
    market_cap: isETF
      ? { sortBy: 'volume', sortOrder: 'desc' }
      : { sortBy: 'market_cap_basic', sortOrder: 'desc' },
    volume: { sortBy: 'volume', sortOrder: 'desc' },
    gainers: { sortBy: 'change', sortOrder: 'desc' },
    losers: { sortBy: 'change', sortOrder: 'asc' },
  };
  const sortCfg = sortMap[sort] || sortMap.market_cap;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filter: filters,
        options: { lang: 'en' },
        markets: [isIndia ? 'india' : 'america'],
        columns: [
          'name',
          'description',
          'close',
          'change',
          'change_abs',
          'volume',
          'market_cap_basic',
          'price_earnings_ttm',
          'sector',
          'exchange',
          'Recommend.All',
        ],
        sort: sortCfg,
        range: [0, limit],
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) return NextResponse.json({ rows: [], totalCount: 0 });

    const json = (await res.json()) as {
      totalCount?: number;
      data?: Array<{ s: string; d: Array<string | number | null> }>;
    };

    const rows = (json.data || [])
      .map((item) => {
        const [
          ticker,
          desc,
          close,
          changePct,
          changeAbs,
          volume,
          mktCap,
          pe,
          sector,
          exchange,
          rec,
        ] = item.d;
        const sym = String(ticker || '').toUpperCase();
        const price = typeof close === 'number' ? close : 0;
        if (!sym || price <= 0) return null;
        const recNum = typeof rec === 'number' && Number.isFinite(rec) ? rec : 0;
        return {
          symbol: isIndia ? `${sym}.NS` : sym,
          displaySymbol: sym,
          tvSymbol: item.s,
          cnbcSymbol: isIndia ? `${sym}-IN` : sym,
          name: String(desc || sym),
          exchange: String(exchange || (isIndia ? 'NSE' : 'NASDAQ')),
          market,
          category: 'stocks' as const,
          price,
          change: typeof changeAbs === 'number' ? changeAbs : 0,
          changePercent: typeof changePct === 'number' ? changePct : 0,
          volume: typeof volume === 'number' ? volume : 0,
          marketCap: typeof mktCap === 'number' ? mktCap : null,
          peRatio: typeof pe === 'number' && Number.isFinite(pe) ? pe : null,
          sector: String(sector || (isETF ? 'ETF' : 'Equity')),
          recommend: recNum,
          rating: formatRating(recNum),
          currency: isIndia ? 'INR' : 'USD',
        };
      })
      .filter(Boolean);

    return NextResponse.json({
      rows,
      totalCount: json.totalCount ?? rows.length,
    });
  } catch {
    clearTimeout(timer);
    return NextResponse.json({ rows: [], totalCount: 0 });
  }
}
