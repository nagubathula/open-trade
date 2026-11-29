'use client';

import { Candle, Timeframe } from '@/types/trading';
import { getTimeframeSeconds, parseTimeframe } from './timeframes';

const NATIVE_BINANCE_WS_INTERVALS = new Set([
  '1s',
  '1m',
  '3m',
  '5m',
  '15m',
  '30m',
  '1h',
  '2h',
  '4h',
  '6h',
  '8h',
  '12h',
  '1d',
  '3d',
  '1w',
  '1M',
]);

export function getBinanceWsInterval(timeframe: Timeframe): {
  wsInterval: string;
  stepSec: number;
  isResampled: boolean;
} {
  const parsed = parseTimeframe(timeframe);
  const stepSec = getTimeframeSeconds(timeframe);
  if (!parsed) {
    return { wsInterval: '1d', stepSec: 86400, isResampled: false };
  }

  const candidate =
    parsed.unit === 'D'
      ? `${parsed.amount}d`
      : parsed.unit === 'W'
      ? `${parsed.amount}w`
      : `${parsed.amount}${parsed.unit}`;

  if (NATIVE_BINANCE_WS_INTERVALS.has(candidate)) {
    return { wsInterval: candidate, stepSec, isResampled: false };
  }

  if (parsed.unit === 's') return { wsInterval: '1s', stepSec, isResampled: true };
  if (parsed.unit === 'm') return { wsInterval: '1m', stepSec, isResampled: true };
  if (parsed.unit === 'h') return { wsInterval: '1h', stepSec, isResampled: true };
  if (parsed.unit === 'D') return { wsInterval: '1d', stepSec, isResampled: true };
  if (parsed.unit === 'W') return { wsInterval: '1w', stepSec, isResampled: true };
  return { wsInterval: '1M', stepSec, isResampled: true };
}

export interface LiveMiniTicker {
  binanceSymbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  volume: number;
}

export interface LiveKlineTick {
  binanceSymbol: string;
  candle: Candle;
}

/**
 * Connects directly to Binance's real-time public WebSocket (zero API key)
 * for sub-second streaming crypto watchlist ticks + active candlestick updates.
 */
export function connectBinanceStream(options: {
  tickerSymbols: string[]; // e.g. ['BTCUSDT', 'ETHUSDT', ...]
  activeKlineSymbol?: string;
  timeframe: Timeframe;
  onMiniTicker: (tick: LiveMiniTicker) => void;
  onKline: (tick: LiveKlineTick) => void;
  onStatusChange?: (connected: boolean) => void;
}): () => void {
  let ws: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const streams: string[] = options.tickerSymbols.map(
    (s) => `${s.toLowerCase()}@miniTicker`
  );
  if (options.activeKlineSymbol) {
    const { wsInterval } = getBinanceWsInterval(options.timeframe);
    streams.push(`${options.activeKlineSymbol.toLowerCase()}@kline_${wsInterval}`);
  }

  const url = `wss://stream.binance.com:9443/stream?streams=${streams.join('/')}`;

  const open = () => {
    if (closed) return;
    try {
      ws = new WebSocket(url);
      ws.onopen = () => {
        options.onStatusChange?.(true);
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          const data = msg?.data;
          if (!data) return;

          if (data.e === '24hrMiniTicker') {
            const price = parseFloat(data.c);
            const openPrice = parseFloat(data.o);
            const high = parseFloat(data.h);
            const low = parseFloat(data.l);
            const volume = parseFloat(data.v);
            if (Number.isFinite(price)) {
              options.onMiniTicker({
                binanceSymbol: String(data.s).toUpperCase(),
                price,
                open: openPrice,
                high,
                low,
                volume,
              });
            }
          } else if (data.e === 'kline' && data.k) {
            const k = data.k;
            const candle: Candle = {
              time: Math.floor(Number(k.t) / 1000),
              open: parseFloat(k.o),
              high: parseFloat(k.h),
              low: parseFloat(k.l),
              close: parseFloat(k.c),
              volume: parseFloat(k.v),
            };
            if (Number.isFinite(candle.close)) {
              options.onKline({
                binanceSymbol: String(data.s).toUpperCase(),
                candle,
              });
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };
      ws.onerror = () => {
        options.onStatusChange?.(false);
      };
      ws.onclose = () => {
        options.onStatusChange?.(false);
        if (!closed) {
          reconnectTimer = setTimeout(open, 3000);
        }
      };
    } catch {
      options.onStatusChange?.(false);
    }
  };

  open();

  return () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
  };
}

/**
 * Optional real-time US stock WebSocket via Finnhub (free tier supports real-time NYSE/NASDAQ trade ticks).
 * Activates automatically when NEXT_PUBLIC_FINNHUB_API_KEY or a saved key is provided.
 */
export function connectFinnhubStream(options: {
  apiKey: string;
  symbols: string[];
  onTrade: (symbol: string, price: number, volume: number, timestampMs: number) => void;
  onStatusChange?: (connected: boolean) => void;
}): () => void {
  if (!options.apiKey || options.symbols.length === 0) return () => {};
  let ws: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const open = () => {
    if (closed) return;
    try {
      ws = new WebSocket(`wss://ws.finnhub.io?token=${encodeURIComponent(options.apiKey)}`);
      ws.onopen = () => {
        options.onStatusChange?.(true);
        for (const sym of options.symbols) {
          ws?.send(JSON.stringify({ type: 'subscribe', symbol: sym }));
        }
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          if (msg.type === 'trade' && Array.isArray(msg.data)) {
            for (const tr of msg.data) {
              if (typeof tr.s === 'string' && typeof tr.p === 'number') {
                options.onTrade(tr.s.toUpperCase(), tr.p, Number(tr.v || 0), Number(tr.t || Date.now()));
              }
            }
          }
        } catch {
          // ignore
        }
      };
      ws.onerror = () => options.onStatusChange?.(false);
      ws.onclose = () => {
        options.onStatusChange?.(false);
        if (!closed) reconnectTimer = setTimeout(open, 4000);
      };
    } catch {
      options.onStatusChange?.(false);
    }
  };

  open();

  return () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
  };
}
