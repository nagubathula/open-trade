'use client';

import { OptionChainResponse, SymbolInfo } from '@/types/trading';

interface CacheRecord {
  data: OptionChainResponse;
  fetchedAt: number;
}

const CLIENT_CACHE = new Map<string, CacheRecord>();
const IN_FLIGHT = new Map<string, Promise<OptionChainResponse | null>>();
const LISTENERS = new Map<string, Set<(data: OptionChainResponse) => void>>();

const TTL_MS = 20_000;

export function getCachedOptionChain(symbol: string): OptionChainResponse | null {
  const key = symbol.toUpperCase();
  return CLIENT_CACHE.get(key)?.data ?? null;
}

export function subscribeOptionChain(
  symbol: string,
  fn: (data: OptionChainResponse) => void
): () => void {
  const key = symbol.toUpperCase();
  let set = LISTENERS.get(key);
  if (!set) {
    set = new Set();
    LISTENERS.set(key, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
  };
}

/**
 * Deduplicated client-side fetcher for /api/options.
 * When multiple chart panes display the same symbol (e.g. NIFTY 1m, 5m, 15m, 1W)
 * or both the Options sidebar and on-chart OI Profile are active, only 1 request fires
 * and every subscriber updates in lockstep.
 */
export async function fetchOptionChainShared(params: {
  symbol: string;
  info: SymbolInfo;
  spot: number;
  change?: number;
  changePercent?: number;
  forceRefresh?: boolean;
}): Promise<OptionChainResponse | null> {
  const { symbol, info, spot, change = 0, changePercent = 0, forceRefresh = false } = params;
  const key = symbol.toUpperCase();
  const cached = CLIENT_CACHE.get(key);

  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < TTL_MS) {
    return cached.data;
  }

  if (!forceRefresh && IN_FLIGHT.has(key)) {
    return IN_FLIGHT.get(key)!;
  }

  const displaySym = (info.displaySymbol || key.replace(/^[A-Z0-9_]+:/, '')).replace(
    /\.(NS|BO)$/,
    ''
  );
  const qs = new URLSearchParams({
    symbol: key,
    displaySymbol: displaySym,
    name: info.name,
    exchange: info.exchange,
    category: info.category,
    tvSymbol: info.tvSymbol || `${info.exchange}:${displaySym}`,
    spot: String(spot || info.basePrice),
    change: String(change),
    changePct: String(changePercent),
    volatility: String(info.volatility || 0.014),
  });
  if (forceRefresh) qs.set('refresh', '1');

  const promise = fetch(`/api/options?${qs.toString()}`)
    .then((r) => (r.ok ? (r.json() as Promise<OptionChainResponse>) : null))
    .then((data) => {
      if (data && Array.isArray(data.expirations)) {
        CLIENT_CACHE.set(key, { data, fetchedAt: Date.now() });
        LISTENERS.get(key)?.forEach((fn) => fn(data));
      }
      return data;
    })
    .catch(() => cached?.data ?? null)
    .finally(() => {
      IN_FLIGHT.delete(key);
    });

  IN_FLIGHT.set(key, promise);
  return promise;
}
