import { NextRequest, NextResponse } from 'next/server';

interface QuoteRequestItem {
  symbol: string;
  binanceSymbol?: string;
  tvSymbol?: string;
  yahooSymbol?: string;
}

interface LiveQuoteResult {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePercent: number;
  volume: number;
  source: 'binance' | 'tradingview' | 'nasdaq';
  marketState?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { items?: QuoteRequestItem[] };
    const items = Array.isArray(body?.items) ? body.items.slice(0, 150) : [];
    if (items.length === 0) {
      return NextResponse.json({ quotes: {} });
    }

    const quotes: Record<string, LiveQuoteResult> = {};

    const cryptoItems = items.filter((i) => i.binanceSymbol);
    const nonCryptoItems = items.filter((i) => !i.binanceSymbol);

    // Run Binance batch (crypto) + TradingView Global Scanner batch (ALL stocks, indices, forex, commodities) in parallel!
    await Promise.all([
      // 1. Binance 24hr batch for Crypto
      (async () => {
        if (cryptoItems.length === 0) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const symbolsParam = encodeURIComponent(
            JSON.stringify(cryptoItems.map((c) => c.binanceSymbol))
          );
          const res = await fetch(
            `https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`,
            { signal: controller.signal, cache: 'no-store' }
          );
          if (!res.ok) return;
          const rows = (await res.json()) as Array<{
            symbol: string;
            lastPrice: string;
            openPrice: string;
            highPrice: string;
            lowPrice: string;
            prevClosePrice: string;
            priceChange: string;
            priceChangePercent: string;
            volume: string;
          }>;
          const byBinance = new Map(rows.map((r) => [r.symbol, r]));
          for (const item of cryptoItems) {
            const r = item.binanceSymbol ? byBinance.get(item.binanceSymbol) : undefined;
            if (!r) continue;
            const price = parseFloat(r.lastPrice);
            const open = parseFloat(r.openPrice);
            const high = parseFloat(r.highPrice);
            const low = parseFloat(r.lowPrice);
            const prevClose = parseFloat(r.prevClosePrice) || open;
            const change = parseFloat(r.priceChange);
            const changePercent = parseFloat(r.priceChangePercent);
            const volume = parseFloat(r.volume);
            if (Number.isFinite(price)) {
              quotes[item.symbol] = {
                symbol: item.symbol,
                price,
                open,
                high,
                low,
                prevClose,
                change,
                changePercent,
                volume,
                source: 'binance',
                marketState: 'REGULAR',
              };
            }
          }
        } catch {
          // ignore
        } finally {
          clearTimeout(timer);
        }
      })(),

      // 2. TradingView Global Scanner batch for ALL Stocks, Indices, Forex, Commodities
      (async () => {
        if (nonCryptoItems.length === 0) return;
        const tvMap = new Map<string, string>(); // tvTicker -> internal symbol
        const tickers: string[] = [];

        for (const item of nonCryptoItems) {
          if (item.tvSymbol) {
            tvMap.set(item.tvSymbol, item.symbol);
            tickers.push(item.tvSymbol);
          } else {
            // Try NASDAQ, NYSE, AMEX for custom searched stocks
            const candidates = [
              `NASDAQ:${item.symbol}`,
              `NYSE:${item.symbol}`,
              `AMEX:${item.symbol}`,
            ];
            for (const c of candidates) {
              tvMap.set(c, item.symbol);
              tickers.push(c);
            }
          }
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5500);
        try {
          const res = await fetch('https://scanner.tradingview.com/global/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              symbols: { tickers },
              columns: ['close', 'open', 'high', 'low', 'change', 'change_abs', 'volume'],
            }),
            signal: controller.signal,
            cache: 'no-store',
          });
          if (!res.ok) return;
          const json = (await res.json()) as {
            data?: Array<{ s: string; d: Array<number | null> }>;
          };
          for (const row of json.data || []) {
            const sym = tvMap.get(row.s);
            if (!sym || quotes[sym]) continue;
            const [close, open, high, low, changePct, changeAbs, volume] = row.d;
            if (typeof close !== 'number' || !Number.isFinite(close)) continue;
            const chgAbs = typeof changeAbs === 'number' && Number.isFinite(changeAbs) ? changeAbs : 0;
            const chgPct = typeof changePct === 'number' && Number.isFinite(changePct) ? changePct : 0;
            const prevClose = close - chgAbs;
            quotes[sym] = {
              symbol: sym,
              price: close,
              open: typeof open === 'number' && Number.isFinite(open) ? open : prevClose,
              high: typeof high === 'number' && Number.isFinite(high) ? high : close,
              low: typeof low === 'number' && Number.isFinite(low) ? low : close,
              prevClose,
              change: chgAbs,
              changePercent: chgPct,
              volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0,
              source: 'tradingview',
              marketState: 'REGULAR',
            };
          }
        } catch {
          // ignore
        } finally {
          clearTimeout(timer);
        }
      })(),
    ]);

    return NextResponse.json({ quotes });
  } catch {
    return NextResponse.json({ quotes: {} }, { status: 200 });
  }
}
