'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTrading } from '@/lib/store';
import { formatPrice, getSymbolInfo } from '@/lib/symbols';

interface BookLevel {
  price: number;
  qty: number;
}

export function DomPanel() {
  const { symbol, quotes, placeOrder } = useTrading();
  const info = getSymbolInfo(symbol);
  const quote = quotes[symbol];
  const livePrice = quote?.price ?? info.basePrice;
  const decimals = info.decimals;

  const [asks, setAsks] = useState<BookLevel[]>([]);
  const [bids, setBids] = useState<BookLevel[]>([]);
  const [isLiveDepth, setIsLiveDepth] = useState(false);
  const [qty, setQty] = useState<string>(livePrice > 1000 ? '0.1' : '10');

  // Stream REAL 100ms Level-2 Order Book directly from Binance WebSocket for crypto pairs
  useEffect(() => {
    setAsks([]);
    setBids([]);
    setIsLiveDepth(false);

    if (!info.binanceSymbol) return;
    let ws: WebSocket | null = null;
    let closed = false;

    try {
      ws = new WebSocket(
        `wss://stream.binance.com:9443/ws/${info.binanceSymbol.toLowerCase()}@depth10@100ms`
      );
      ws.onmessage = (evt) => {
        if (closed) return;
        try {
          const data = JSON.parse(String(evt.data));
          if (Array.isArray(data.asks) && Array.isArray(data.bids)) {
            setIsLiveDepth(true);
            setAsks(
              data.asks
                .slice(0, 10)
                .map((r: [string, string]) => ({ price: parseFloat(r[0]), qty: parseFloat(r[1]) }))
                .reverse()
            );
            setBids(
              data.bids
                .slice(0, 10)
                .map((r: [string, string]) => ({ price: parseFloat(r[0]), qty: parseFloat(r[1]) }))
            );
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }

    return () => {
      closed = true;
      try {
        ws?.close();
      } catch {
        // ignore
      }
    };
  }, [info.binanceSymbol]);

  // For equities/indices/FX without public L2 stream, build an interactive price ladder centered on real live bid/ask
  const displayAsks = useMemo(() => {
    if (isLiveDepth && asks.length > 0) return asks;
    const step = Math.max(Math.pow(10, -decimals), Number((livePrice * 0.0004).toFixed(decimals)));
    return Array.from({ length: 10 }, (_, idx) => {
      const level = 10 - idx;
      return {
        price: Number((livePrice + step * level).toFixed(decimals)),
        qty: Math.round((120 + ((level * 73) % 340)) * (livePrice < 10 ? 25 : 1)),
      };
    });
  }, [isLiveDepth, asks, livePrice, decimals]);

  const displayBids = useMemo(() => {
    if (isLiveDepth && bids.length > 0) return bids;
    const step = Math.max(Math.pow(10, -decimals), Number((livePrice * 0.0004).toFixed(decimals)));
    return Array.from({ length: 10 }, (_, idx) => {
      const level = idx + 1;
      return {
        price: Number((livePrice - step * level).toFixed(decimals)),
        qty: Math.round((130 + ((level * 89) % 360)) * (livePrice < 10 ? 25 : 1)),
      };
    });
  }, [isLiveDepth, bids, livePrice, decimals]);

  const maxQty = useMemo(() => {
    return Math.max(
      1e-6,
      ...displayAsks.map((a) => a.qty),
      ...displayBids.map((b) => b.qty)
    );
  }, [displayAsks, displayBids]);

  const totalBids = displayBids.reduce((s, b) => s + b.qty, 0);
  const totalAsks = displayAsks.reduce((s, a) => s + a.qty, 0);
  const bidPct = totalBids + totalAsks > 0 ? (totalBids / (totalBids + totalAsks)) * 100 : 50;

  const parsedQty = Math.max(0.01, parseFloat(qty) || 1);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-[36px] shrink-0 items-center justify-between border-b border-tv-border px-3">
        <span className="text-[13px] font-semibold text-tv-text">DOM / Order Book</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
            isLiveDepth
              ? 'bg-tv-green/15 text-tv-green'
              : 'bg-tv-blue/15 text-tv-blue'
          }`}
        >
          {isLiveDepth ? 'L2 LIVE WS' : 'PRICE LADDER'}
        </span>
      </div>

      {/* Quick Order Size Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-tv-border px-3 py-2">
        <span className="text-[11px] font-bold text-tv-text">{symbol}</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[10.5px] text-tv-muted">Qty:</span>
          <input
            type="number"
            step="any"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-20 rounded border border-tv-border bg-tv-bg px-2 py-0.5 text-right text-xs text-tv-text tabular-nums outline-none focus:border-tv-blue"
          />
        </div>
      </div>

      {/* Column Headers */}
      <div className="grid grid-cols-3 border-b border-tv-border px-3 py-1 text-[10.5px] font-medium text-tv-muted">
        <span>Bid Size</span>
        <span className="text-center">Price</span>
        <span className="text-right">Ask Size</span>
      </div>

      {/* Ladder */}
      <div className="flex-1 overflow-y-auto tabular-nums">
        {/* Asks (click to place Sell Limit) */}
        {displayAsks.map((row, idx) => {
          const widthPct = Math.min(100, (row.qty / maxQty) * 100);
          return (
            <div
              key={`a-${idx}`}
              onClick={() =>
                placeOrder({
                  symbol,
                  side: 'sell',
                  type: 'limit',
                  qty: parsedQty,
                  price: row.price,
                })
              }
              title={`Click to place Sell Limit @ ${formatPrice(row.price, decimals)}`}
              className="relative grid cursor-pointer grid-cols-3 items-center px-3 py-1 text-[11.5px] hover:bg-tv-hover/70"
            >
              <div
                className="pointer-events-none absolute bottom-0 right-0 top-0 bg-tv-red/15"
                style={{ width: `${widthPct * 0.48}%` }}
              />
              <span />
              <span className="relative text-center font-semibold text-tv-red">
                {formatPrice(row.price, decimals)}
              </span>
              <span className="relative text-right text-tv-text">
                {row.qty >= 1000 ? `${(row.qty / 1000).toFixed(2)}K` : row.qty.toFixed(row.qty < 10 ? 3 : 0)}
              </span>
            </div>
          );
        })}

        {/* Mid / Spread Bar */}
        <div className="flex items-center justify-between border-y border-tv-border bg-tv-surface2 px-3 py-1.5 text-xs">
          <span className="font-bold text-tv-text">{formatPrice(livePrice, decimals)}</span>
          <span className="text-[10.5px] text-tv-muted">
            Click row = Limit Order
          </span>
        </div>

        {/* Bids (click to place Buy Limit) */}
        {displayBids.map((row, idx) => {
          const widthPct = Math.min(100, (row.qty / maxQty) * 100);
          return (
            <div
              key={`b-${idx}`}
              onClick={() =>
                placeOrder({
                  symbol,
                  side: 'buy',
                  type: 'limit',
                  qty: parsedQty,
                  price: row.price,
                })
              }
              title={`Click to place Buy Limit @ ${formatPrice(row.price, decimals)}`}
              className="relative grid cursor-pointer grid-cols-3 items-center px-3 py-1 text-[11.5px] hover:bg-tv-hover/70"
            >
              <div
                className="pointer-events-none absolute bottom-0 left-0 top-0 bg-tv-green/15"
                style={{ width: `${widthPct * 0.48}%` }}
              />
              <span className="relative text-tv-text">
                {row.qty >= 1000 ? `${(row.qty / 1000).toFixed(2)}K` : row.qty.toFixed(row.qty < 10 ? 3 : 0)}
              </span>
              <span className="relative text-center font-semibold text-tv-green">
                {formatPrice(row.price, decimals)}
              </span>
              <span />
            </div>
          );
        })}
      </div>

      {/* Buy/Sell Depth Imbalance Meter */}
      <div className="border-t border-tv-border p-2.5 text-[10.5px]">
        <div className="mb-1 flex justify-between font-semibold tabular-nums">
          <span className="text-tv-green">Bids {bidPct.toFixed(0)}%</span>
          <span className="text-tv-red">Asks {(100 - bidPct).toFixed(0)}%</span>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-tv-red/70">
          <div className="h-full bg-tv-green" style={{ width: `${bidPct}%` }} />
        </div>
      </div>
    </div>
  );
}
