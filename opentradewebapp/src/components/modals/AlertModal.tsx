'use client';

import React, { useEffect, useState } from 'react';
import { useTrading } from '@/lib/store';
import { AlertCondition } from '@/types/trading';
import { SYMBOL_MAP } from '@/lib/symbols';
import { Bell, X } from 'lucide-react';

export function AlertModal() {
  const {
    alertModalOpen,
    setAlertModalOpen,
    alertPrefillPrice,
    symbol,
    quotes,
    addAlert,
  } = useTrading();

  const decimals = SYMBOL_MAP[symbol]?.decimals ?? 2;
  const currentPrice = quotes[symbol]?.price ?? SYMBOL_MAP[symbol]?.basePrice ?? 100;

  const [condition, setCondition] = useState<AlertCondition>('crossing');
  const [price, setPrice] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [webhookUrl, setWebhookUrl] = useState<string>('');
  const [playSound, setPlaySound] = useState<boolean>(true);

  useEffect(() => {
    if (alertModalOpen) {
      const p = alertPrefillPrice ?? currentPrice;
      setPrice(p.toFixed(decimals));
      setName(`${symbol} Alert`);
      setMessage(`${symbol} crossed ${p.toFixed(decimals)}`);
    }
  }, [alertModalOpen, alertPrefillPrice, currentPrice, symbol, decimals]);

  if (!alertModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = parseFloat(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) return;
    addAlert({
      symbol,
      condition,
      price: numPrice,
      name: name.trim() || `${symbol} Alert`,
      message: message.trim() || `${symbol} ${condition} ${numPrice}`,
      webhookUrl: webhookUrl.trim() || undefined,
      playSound,
    });
    setAlertModalOpen(false);
  };

  return (
    <div
      onClick={() => setAlertModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="tv-popover w-[92vw] max-w-[420px] rounded-lg overflow-hidden text-xs"
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <div className="flex items-center gap-2 font-bold text-sm text-tv-text">
            <Bell className="h-4 w-4 text-amber-400" />
            Create Alert on {symbol}
          </div>
          <button
            type="button"
            onClick={() => setAlertModalOpen(false)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div>
            <label className="mb-1 block text-[11px] text-tv-muted">Condition</label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as AlertCondition)}
              className="w-full rounded border border-tv-border bg-tv-bg px-2.5 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
            >
              <option value="crossing">Crossing</option>
              <option value="crossing_up">Crossing Up</option>
              <option value="crossing_down">Crossing Down</option>
              <option value="greater_than">Greater Than</option>
              <option value="less_than">Less Than</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-tv-muted">
              Value (Current: {currentPrice.toFixed(decimals)})
            </label>
            <input
              type="number"
              step="any"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded border border-tv-border bg-tv-bg px-2.5 py-2 text-xs text-tv-text tabular-nums outline-none focus:border-tv-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-tv-muted">Alert Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-tv-border bg-tv-bg px-2.5 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-tv-muted">Message</label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full resize-none rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-xs text-tv-text outline-none focus:border-tv-blue"
            />
          </div>

          <div className="space-y-2 border-t border-tv-border pt-2.5">
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] text-tv-muted">
                <span>Webhook URL (JSON POST)</span>
                <span className="rounded bg-tv-blue/15 px-1 text-[9.5px] font-bold text-tv-blue">
                  PRO
                </span>
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://your-bot-or-discord-webhook..."
                className="w-full rounded border border-tv-border bg-tv-bg px-2.5 py-1.5 text-xs text-tv-text outline-none focus:border-tv-blue"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between text-[11px] text-tv-text">
              <span>Play Alert Sound Chime</span>
              <input
                type="checkbox"
                checked={playSound}
                onChange={(e) => setPlaySound(e.target.checked)}
                className="accent-tv-blue"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-tv-border px-4 py-3">
          <button
            type="button"
            onClick={() => setAlertModalOpen(false)}
            className="rounded border border-tv-border px-3 py-1.5 font-medium text-tv-text hover:bg-tv-hover"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded bg-tv-blue px-4 py-1.5 font-semibold text-white hover:bg-tv-blueHover"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
}
