import { NextRequest, NextResponse } from 'next/server';
import {
  fetchGrowwLiveEquityQuote,
  fetchNseLiveIndices,
  ParsedIndiaTarget,
  parseIndiaTarget,
} from '@/lib/indiaLiveFeed';

interface QuoteRequestItem {
  symbol: string;
  exchange?: string;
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
  source: 'binance' | 'nse' | 'tradingview' | 'nasdaq';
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

    const cryptoItems: QuoteRequestItem[] = [];
    const indiaItems: Array<{ item: QuoteRequestItem; target: ParsedIndiaTarget }> = [];
    const nonCryptoItems: QuoteRequestItem[] = [];

    for (const item of items) {
      if (item.binanceSymbol) {
        cryptoItems.push(item);
        continue;
      }
      const indiaTarget = parseIndiaTarget({
        symbol: item.symbol,
        exchange: item.exchange,
        tvSymbol: item.tvSymbol,
      });
      if (indiaTarget) {
        indiaItems.push({ item, target: indiaTarget });
      }
      // Keep in nonCryptoItems too as instant fallback for any Indian symbol Groww/NSE didn't return (e.g. SENSEX)
      nonCryptoItems.push(item);
    }

    // Run Binance (crypto) + Live India (Groww LIVE_PRICE + NSE allIndices) + TradingView Global Scanner in parallel!
    const tvFallbackQuotes: Record<string, LiveQuoteResult> = {};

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

      // 2. TRUE ZERO-DELAY LIVE INDIAN QUOTES (Groww LIVE_PRICE for NSE/BSE equities + NSE allIndices for NIFTY/BANKNIFTY)
      (async () => {
        if (indiaItems.length === 0) return;
        const indexEntries = indiaItems.filter((x) => x.target.isIndex && x.target.nseIndexName);
        const equityEntries = indiaItems.filter((x) => !x.target.isIndex).slice(0, 30);

        await Promise.all([
          // 2a. Live NSE Indices via single allIndices call (cached 3s)
          (async () => {
            if (indexEntries.length === 0) return;
            const idxMap = await fetchNseLiveIndices().catch(() => new Map());
            for (const { item, target } of indexEntries) {
              const live = target.nseIndexName
                ? idxMap.get(target.nseIndexName.toUpperCase())
                : undefined;
              if (!live) continue;
              quotes[item.symbol] = {
                symbol: item.symbol,
                price: live.price,
                open: live.open,
                high: live.high,
                low: live.low,
                prevClose: live.prevClose,
                change: live.change,
                changePercent: live.changePercent,
                volume: live.volume,
                source: 'nse',
                marketState: 'REGULAR',
              };
            }
          })(),

          // 2b. Live NSE/BSE Equities via Groww LIVE_PRICE in parallel
          Promise.all(
            equityEntries.map(async ({ item, target }) => {
              const live = await fetchGrowwLiveEquityQuote(target).catch(() => null);
              if (!live) return;
              quotes[item.symbol] = {
                symbol: item.symbol,
                price: live.price,
                open: live.open,
                high: live.high,
                low: live.low,
                prevClose: live.prevClose,
                change: live.change,
                changePercent: live.changePercent,
                volume: live.volume,
                source: 'nse',
                marketState: 'REGULAR',
              };
            })
          ),
        ]);
      })(),

      // 3. TradingView Global Scanner batch for US/Global Stocks, Indices, Forex, Commodities & fallback
      (async () => {
        if (nonCryptoItems.length === 0) return;
        const tvMap = new Map<string, string>(); // tvTicker -> internal symbol
        const tickers: string[] = [];

        for (const item of nonCryptoItems) {
          if (item.tvSymbol) {
            tvMap.set(item.tvSymbol, item.symbol);
            tickers.push(item.tvSymbol);
          } else {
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
            if (!sym || tvFallbackQuotes[sym]) continue;
            const [close, open, high, low, changePct, changeAbs, volume] = row.d;
            if (typeof close !== 'number' || !Number.isFinite(close)) continue;
            const chgAbs = typeof changeAbs === 'number' && Number.isFinite(changeAbs) ? changeAbs : 0;
            const chgPct = typeof changePct === 'number' && Number.isFinite(changePct) ? changePct : 0;
            const prevClose = close - chgAbs;
            tvFallbackQuotes[sym] = {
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

    // Merge TradingView scanner quotes ONLY for symbols not already populated by zero-delay Binance or Live NSE/Groww!
    for (const [sym, q] of Object.entries(tvFallbackQuotes)) {
      if (!quotes[sym]) {
        quotes[sym] = q;
      }
    }

    return NextResponse.json({ quotes });
  } catch {
    return NextResponse.json({ quotes: {} }, { status: 200 });
  }
}
