'use client';

import React, { useState } from 'react';
import { DEFAULT_CHART_SETTINGS, useTrading } from '@/lib/store';
import {
  getTimezoneDisplayLabel,
  getTimezoneOffsetLabel,
  TIMEZONE_OPTIONS,
} from '@/lib/timezone';
import { Settings, Star, X } from 'lucide-react';

export function SettingsModal() {
  const {
    settingsModalOpen,
    setSettingsModalOpen,
    settings,
    updateSettings,
    theme,
    toggleTheme,
    timezone,
    resolvedTimezone,
    setTimezone,
    favoriteTimezones,
    toggleFavoriteTimezone,
    wsConnected,
    finnhubWsConnected,
    finnhubApiKey,
    setFinnhubApiKey,
    liveQuoteCount,
  } = useTrading();
  const [tab, setTab] = useState<'symbol' | 'status' | 'canvas' | 'trading' | 'feed'>('symbol');
  const [keyInput, setKeyInput] = useState(finnhubApiKey);

  if (!settingsModalOpen) return null;

  return (
    <div
      onClick={() => setSettingsModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover flex h-[460px] w-[92vw] max-w-[580px] flex-col overflow-hidden rounded-lg text-xs"
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-tv-text">
            <Settings className="h-4 w-4 text-tv-muted" />
            Chart Settings
          </div>
          <button
            onClick={() => setSettingsModalOpen(false)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          {/* Sidebar */}
          <div className="w-[140px] border-r border-tv-border bg-tv-surface2/40 p-2 space-y-0.5">
            {(
              [
                { id: 'symbol', label: 'Symbol' },
                { id: 'status', label: 'Status line' },
                { id: 'canvas', label: 'Canvas' },
                { id: 'trading', label: 'Trading' },
                { id: 'feed', label: 'Live Data Feed' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`w-full rounded px-2.5 py-2 text-left font-medium ${
                  tab === item.id
                    ? 'bg-tv-blue/15 text-tv-blue font-semibold'
                    : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Controls */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {tab === 'symbol' && (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-tv-muted">
                  Candles
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-tv-text">Bullish Body &amp; Wick</span>
                  <input
                    type="color"
                    value={settings.upColor}
                    onChange={(e) =>
                      updateSettings({
                        upColor: e.target.value,
                        wickUpColor: e.target.value,
                      })
                    }
                    className="h-6 w-10 cursor-pointer rounded border border-tv-border bg-transparent"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-tv-text">Bearish Body &amp; Wick</span>
                  <input
                    type="color"
                    value={settings.downColor}
                    onChange={(e) =>
                      updateSettings({
                        downColor: e.target.value,
                        wickDownColor: e.target.value,
                      })
                    }
                    className="h-6 w-10 cursor-pointer rounded border border-tv-border bg-transparent"
                  />
                </div>
                <ToggleRow
                  label="Show Volume Histogram"
                  checked={settings.showVolume}
                  onChange={(v) => updateSettings({ showVolume: v })}
                />
                <ToggleRow
                  label="Countdown to Bar Close"
                  checked={settings.showCountdown !== false}
                  onChange={(v) => updateSettings({ showCountdown: v })}
                />
                <div className="border-t border-tv-border pt-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-tv-muted">
                      Timezone
                    </span>
                    <span className="text-[11px] text-tv-blue font-medium">
                      {resolvedTimezone} ({getTimezoneOffsetLabel(resolvedTimezone)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-tv-text truncate">
                      {getTimezoneDisplayLabel(timezone, resolvedTimezone)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleFavoriteTimezone(timezone)}
                        title={
                          favoriteTimezones.includes(timezone)
                            ? 'Remove current timezone from favorites'
                            : 'Add current timezone to favorites'
                        }
                        className={`rounded border border-tv-border p-1 transition-colors ${
                          favoriteTimezones.includes(timezone)
                            ? 'border-amber-400/50 bg-amber-400/10 text-amber-400'
                            : 'text-tv-muted hover:bg-tv-hover hover:text-amber-400'
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            favoriteTimezones.includes(timezone) ? 'fill-amber-400' : ''
                          }`}
                        />
                      </button>
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="max-w-[205px] rounded border border-tv-border bg-tv-bg px-2 py-1 text-xs text-tv-text outline-none focus:border-tv-blue"
                      >
                        {favoriteTimezones.length > 0 && (
                          <optgroup label="Favorites">
                            {TIMEZONE_OPTIONS.filter((opt) =>
                              favoriteTimezones.includes(opt.id)
                            ).map((opt) => (
                              <option key={`fav-${opt.id}`} value={opt.id}>
                                ★ {opt.label}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="All Timezones">
                          {TIMEZONE_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                    </div>
                  </div>
                </div>
              </>
            )}

            {tab === 'status' && (
              <>
                <ToggleRow
                  label="Show OHLC Values"
                  checked={settings.showOHLC}
                  onChange={(v) => updateSettings({ showOHLC: v })}
                />
                <ToggleRow
                  label="Show Instant Buy / Sell Buttons"
                  checked={settings.showBuySellButtons}
                  onChange={(v) => updateSettings({ showBuySellButtons: v })}
                />
              </>
            )}

            {tab === 'canvas' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-tv-text">Color Theme</span>
                  <button
                    onClick={toggleTheme}
                    className="rounded border border-tv-border bg-tv-surface2 px-3 py-1 font-semibold capitalize text-tv-text hover:bg-tv-hover"
                  >
                    {theme} Mode
                  </button>
                </div>
                <ToggleRow
                  label="Grid Lines"
                  checked={settings.showGrid}
                  onChange={(v) => updateSettings({ showGrid: v })}
                />
                <ToggleRow
                  label="Symbol Watermark"
                  checked={settings.showWatermark}
                  onChange={(v) => updateSettings({ showWatermark: v })}
                />
                <ToggleRow
                  label="Crosshair Lines"
                  checked={settings.showCrosshair}
                  onChange={(v) => updateSettings({ showCrosshair: v })}
                />
              </>
            )}

            {tab === 'trading' && (
              <>
                <ToggleRow
                  label="Show Positions & Orders on Chart"
                  checked={settings.showPositionsOnChart}
                  onChange={(v) => updateSettings({ showPositionsOnChart: v })}
                />
                <ToggleRow
                  label="Show Active Alert Lines on Chart"
                  checked={settings.showAlertsOnChart}
                  onChange={(v) => updateSettings({ showAlertsOnChart: v })}
                />
                <ToggleRow
                  label="Instant Order Placement Buttons"
                  checked={settings.showBuySellButtons}
                  onChange={(v) => updateSettings({ showBuySellButtons: v })}
                />
              </>
            )}

            {tab === 'feed' && (
              <div className="space-y-3">
                <div className="rounded border border-tv-border bg-tv-surface2/60 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-tv-text">Crypto Stream (Binance WebSocket)</span>
                    <span className={`font-semibold ${wsConnected ? 'text-tv-green' : 'text-amber-400'}`}>
                      {wsConnected ? '● Connected (Sub-second)' : '● Connecting...'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-tv-text">Stocks / Indices / FX / Gold</span>
                    <span className="font-semibold text-tv-green">
                      ● Live ({liveQuoteCount} tickers synced)
                    </span>
                  </div>
                  <div className="text-[11px] text-tv-muted">
                    Stocks, ETFs, SPX, NDX, DJI, VIX, Forex &amp; Commodities pull real OHLCV bars &amp; quotes from CNBC, Nasdaq, and global market feeds with zero API key. Note: US stock markets tick actively Mon–Fri 9:30–16:00 ET (plus pre/post market).
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-tv-border pt-3">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-tv-text">
                      Optional: Finnhub Real-Time Stock WebSocket Key
                    </label>
                    {finnhubWsConnected && (
                      <span className="text-[11px] font-semibold text-tv-green">● WS Active</span>
                    )}
                  </div>
                  <p className="text-[11px] text-tv-muted">
                    Add a free Finnhub API key (finnhub.io) for millisecond NYSE/NASDAQ trade-by-trade WebSocket ticks directly in the browser.
                  </p>
                  <div className="flex gap-2 pt-1">
                    <input
                      type="password"
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder="Paste Finnhub API key..."
                      className="flex-1 rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-xs text-tv-text outline-none focus:border-tv-blue"
                    />
                    <button
                      onClick={() => setFinnhubApiKey(keyInput)}
                      className="rounded bg-tv-blue px-3 py-1.5 font-semibold text-white hover:bg-tv-blueHover"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-tv-border px-4 py-3">
          <button
            onClick={() => updateSettings(DEFAULT_CHART_SETTINGS)}
            className="text-tv-muted hover:text-tv-text"
          >
            Reset to Defaults
          </button>
          <button
            onClick={() => setSettingsModalOpen(false)}
            className="rounded bg-tv-blue px-4 py-1.5 font-semibold text-white hover:bg-tv-blueHover"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between">
      <span className="text-tv-text">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-tv-blue"
      />
    </label>
  );
}
