import { Candle } from '@/types/trading';
import { executePineScript } from './runtime';
import { PineExecutionResult, PineInputValue } from './types';

export * from './types';
export { tokenizePine } from './lexer';
export { parsePineScript } from './parser';
export { executePineScript } from './runtime';

// Synthetic sample bars for quick syntax/metadata inspection when chart candles aren't loaded yet
const PROBE_CANDLES: Candle[] = Array.from({ length: 40 }, (_, i) => {
  const base = 100 + Math.sin(i / 4) * 5 + i * 0.2;
  return {
    time: 1700000000 + i * 3600,
    open: base,
    high: base + 1.5,
    low: base - 1.2,
    close: base + 0.4,
    volume: 1000 + i * 25,
  };
});

/**
 * Compiles & inspects a Pine Script v5/v6 source to extract metadata (title, overlay, inputs)
 * and catch any syntax/runtime errors immediately.
 */
export function inspectPineScript(
  source: string,
  candles?: Candle[],
  inputOverrides: Record<string, PineInputValue> = {}
): PineExecutionResult {
  const sample = candles && candles.length >= 10 ? candles.slice(-80) : PROBE_CANDLES;
  return executePineScript(source, sample, inputOverrides);
}

// Built-in Pine Script v6 starter templates for traders
export const PINE_TEMPLATES = {
  blank_indicator: `//@version=6
indicator("My Custom Indicator", shorttitle="MyInd", overlay=true)

length = input.int(20, "EMA Length", minval=1)
src = input.source(close, "Source")
col = input.color(#2962FF, "Line Color")

emaVal = ta.ema(src, length)
plot(emaVal, title="EMA", color=col, linewidth=2)
`,
  dual_ema_signals: `//@version=6
indicator("Dual EMA Trend + Signals", shorttitle="EMA Cross", overlay=true)

fastLen = input.int(9, "Fast EMA", minval=1)
slowLen = input.int(21, "Slow EMA", minval=2)

fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
trendColor = fast >= slow ? #089981 : #F23645

p1 = plot(fast, title="Fast EMA", color=trendColor, linewidth=2)
p2 = plot(slow, title="Slow EMA", color=#FF9800, linewidth=2)
fill(p1, p2, color=color.new(trendColor, 85), title="Ribbon Fill")

bullCross = ta.crossover(fast, slow)
bearCross = ta.crossunder(fast, slow)

plotshape(bullCross, title="Buy", style=shape.triangleup, location=location.belowbar, color=#089981, text="BUY")
plotshape(bearCross, title="Sell", style=shape.triangledown, location=location.abovebar, color=#F23645, text="SELL")
`,
  rsi_momentum_pane: `//@version=6
indicator("RSI Momentum + Smoothed MA", shorttitle="RSI+", overlay=false)

len = input.int(14, "RSI Length", minval=2)
maLen = input.int(9, "Signal MA", minval=2)
ob = input.int(70, "Overbought")
os = input.int(30, "Oversold")

rsiVal = ta.rsi(close, len)
rsiMa = ta.ema(rsiVal, maLen)
rsiCol = rsiVal >= ob ? #F23645 : rsiVal <= os ? #089981 : #7E57C2

plot(rsiVal, title="RSI", color=rsiCol, linewidth=2)
plot(rsiMa, title="RSI MA", color=#FFEB3B, linewidth=1)
hline(ob, "Overbought", color=#F23645, linestyle=hline.style_dashed)
hline(50, "Midline", color=#787B86, linestyle=hline.style_dotted)
hline(os, "Oversold", color=#089981, linestyle=hline.style_dashed)
`,
  supertrend_v6: `//@version=6
indicator("SuperTrend v6 Custom", shorttitle="ST v6", overlay=true)

atrPeriod = input.int(10, "ATR Period", minval=1)
factor = input.float(3.0, "Multiplier", step=0.1)

[st, dir] = ta.supertrend(factor, atrPeriod)
plot(dir < 0 ? st : na, title="Bullish Trail", color=#089981, style=plot.style_linebr, linewidth=2)
plot(dir > 0 ? st : na, title="Bearish Trail", color=#F23645, style=plot.style_linebr, linewidth=2)

plotshape(ta.change(dir) < 0, title="Long Flip", style=shape.triangleup, location=location.belowbar, color=#089981, text="UP")
plotshape(ta.change(dir) > 0, title="Short Flip", style=shape.triangledown, location=location.abovebar, color=#F23645, text="DN")
`,
  blank_strategy: `//@version=6
strategy("My Custom Strategy", shorttitle="MyStrat", overlay=true, initial_capital=100000)

fastLen = input.int(9, "Fast EMA", minval=1)
slowLen = input.int(21, "Slow EMA", minval=2)

fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)

if ta.crossunder(fast, slow)
    strategy.close("Long")

plot(fast, title="Fast EMA", color=#2962FF, linewidth=2)
plot(slow, title="Slow EMA", color=#FF6D00, linewidth=2)
`,
} as const;
