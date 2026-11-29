import { IndicatorConfig, IndicatorType, Timeframe } from '@/types/trading';
import { getTimeframeSeconds } from './timeframes';

export interface IndicatorScriptInfo {
  title: string;
  shortTitle: string;
  category: string;
  author: string;
  pineVersion: string;
  summary: string;
  formula: string;
  usage: string;
}

export const INDICATOR_SCRIPT_META: Record<IndicatorType, IndicatorScriptInfo> = {
  SMA: {
    title: 'Moving Average Simple',
    shortTitle: 'SMA',
    category: 'Moving Averages',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Calculates the unweighted arithmetic mean of closing prices over the selected lookback period.',
    formula: 'SMA(n) = (C₁ + C₂ + … + Cₙ) / n',
    usage: 'Use to identify primary trend direction and dynamic support/resistance zones.',
  },
  EMA: {
    title: 'Moving Average Exponential',
    shortTitle: 'EMA',
    category: 'Moving Averages',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Applies exponentially greater weight to recent candles so the average reacts faster to price shifts than SMA.',
    formula: 'EMAₜ = α·Cₜ + (1 - α)·EMAₜ₋₁,  α = 2 / (n + 1)',
    usage: 'Popular for trend-following crossovers (e.g., EMA 20 / EMA 50) and pullback entries.',
  },
  BB: {
    title: 'Bollinger Bands',
    shortTitle: 'BB',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Volatility envelope plotted ±k standard deviations around a simple moving average.',
    formula: 'Upper/Lower = SMA(n) ± mult · σ(n)',
    usage: 'Spot volatility squeezes, mean-reversion extremes, and breakout expansions.',
  },
  VWAP: {
    title: 'Volume Weighted Average Price',
    shortTitle: 'VWAP',
    category: 'Volume & Volatility',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Institutional benchmark weighting typical price (H+L+C)/3 by cumulative bar volume.',
    formula: 'VWAP = Σ(TypicalPrice · Volume) / Σ(Volume)',
    usage: 'Price above VWAP signals intraday bullish control; below signals bearish distribution.',
  },
  SUPERTREND: {
    title: 'SuperTrend',
    shortTitle: 'SuperTrend',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'ATR-based trailing trend stop that flips between bullish green support and bearish red resistance.',
    formula: 'HL2 ± factor · ATR(period)',
    usage: 'Effective as a trailing stop-loss and directional filter in trending markets.',
  },
  ICHIMOKU: {
    title: 'Ichimoku Cloud',
    shortTitle: 'Ichimoku',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'All-in-one equilibrium system combining Tenkan-sen, Kijun-sen, and Senkou Span A/B cloud.',
    formula: 'Tenkan = (H₉+L₉)/2,  Kijun = (H₂₆+L₂₆)/2',
    usage: 'Evaluate trend bias above/below the cloud, momentum crosses, and future support/resistance.',
  },
  PSAR: {
    title: 'Parabolic SAR',
    shortTitle: 'PSAR',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Stop-and-Reverse dotted trail that accelerates toward price as a trend matures.',
    formula: 'SARₜ₊₁ = SARₜ + AF · (EP - SARₜ)',
    usage: 'Trail stops tightly in strong directional moves; avoid in flat chop.',
  },
  PIVOTS: {
    title: 'Pivot Points Standard',
    shortTitle: 'Pivots',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Classic floor-trader Pivot (P), Support (S1–S2), and Resistance (R1–R2) levels derived from prior H/L/C.',
    formula: 'P = (H + L + C) / 3;  R1 = 2P - L;  S1 = 2P - H',
    usage: 'Key horizontal reaction zones watched by intraday and swing traders.',
  },
  DONCHIAN: {
    title: 'Donchian Channels',
    shortTitle: 'DC',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Plots the highest high and lowest low over the last N periods with a midpoint line.',
    formula: 'Upper = max(H, n),  Lower = min(L, n)',
    usage: 'Classic Turtle Trading breakout channel indicator.',
  },
  KELTNER: {
    title: 'Keltner Channels',
    shortTitle: 'KC',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'ATR-based volatility channel centered around an Exponential Moving Average.',
    formula: 'Upper/Lower = EMA(n) ± mult · ATR(n)',
    usage: 'Combine with Bollinger Bands to detect TTM Squeeze breakouts.',
  },
  VPVR: {
    title: 'Volume Profile Visible Range',
    shortTitle: 'VPVR',
    category: 'Volume & Volatility',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Horizontal histogram of traded volume per price bucket across the visible chart window, highlighting Point of Control (POC).',
    formula: 'Volume aggregated into N horizontal price bins',
    usage: 'Locate high-volume institutional acceptance nodes and low-volume liquidity gaps.',
  },
  AUTO_PATTERNS: {
    title: 'Auto Candlestick Patterns',
    shortTitle: 'Patterns',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Automatically scans bars for Engulfing, Hammer, Shooting Star, and Doji reversal formations.',
    formula: 'Body/wick ratio + multi-candle engulfing rules',
    usage: 'Highlights price-action triggers directly on chart candles.',
  },
  AUTO_SR: {
    title: 'Auto Support & Resistance',
    shortTitle: 'Auto S/R',
    category: 'Trend & Channels',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Detects swing-high and swing-low fractal clusters to plot major horizontal support & resistance zones.',
    formula: 'Local swing fractal clustering by tolerance',
    usage: 'Instant structural levels without manual line drawing.',
  },
  VOLUME: {
    title: 'Volume',
    shortTitle: 'Vol',
    category: 'Volume & Volatility',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Displays traded share/contract volume per candle colored by bullish/bearish close.',
    formula: 'Bar Volume',
    usage: 'Confirm breakout conviction and spot climax exhaustion.',
  },
  RSI: {
    title: 'Relative Strength Index',
    shortTitle: 'RSI',
    category: 'Oscillators',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Wilder momentum oscillator bounded 0–100 measuring the speed and magnitude of directional price changes.',
    formula: 'RSI = 100 - 100 / (1 + AvgGain / AvgLoss)',
    usage: 'Above 70 signals overbought conditions, below 30 oversold; watch bullish/bearish divergences and optional RSI MA crosses.',
  },
  MACD: {
    title: 'Moving Average Convergence Divergence',
    shortTitle: 'MACD',
    category: 'Oscillators',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Trend-following momentum oscillator plotting fast EMA minus slow EMA, Signal EMA, and Histogram.',
    formula: 'MACD = EMA(fast) - EMA(slow),  Signal = EMA(MACD, sig)',
    usage: 'Track signal-line crossovers, zero-line flips, and histogram momentum shifts.',
  },
  STOCH: {
    title: 'Stochastic Oscillator',
    shortTitle: 'Stoch',
    category: 'Oscillators',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Compares closing price relative to its high-low range over K periods (%K and %D signal).',
    formula: '%K = 100 · (C - Lₖ) / (Hₖ - Lₖ)',
    usage: 'Effective in range-bound markets around 80/20 overbought/oversold thresholds.',
  },
  ATR: {
    title: 'Average True Range',
    shortTitle: 'ATR',
    category: 'Volume & Volatility',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Wilder volatility gauge measuring average candle range including overnight gaps.',
    formula: 'TR = max(H-L, |H-Cprev|, |L-Cprev|)',
    usage: 'Size positions and set volatility-adjusted stop losses (e.g., 1.5×–2× ATR).',
  },
  ADX: {
    title: 'Average Directional Index',
    shortTitle: 'ADX',
    category: 'Oscillators',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Quantifies trend strength (ADX) alongside directional indicators (+DI and -DI).',
    formula: 'DX = 100 · |+DI - -DI| / (+DI + -DI)',
    usage: 'ADX > 25 confirms a strong trend; +DI above -DI indicates bullish directional pressure.',
  },
  CCI: {
    title: 'Commodity Channel Index',
    shortTitle: 'CCI',
    category: 'Oscillators',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Measures current typical price deviation relative to its statistical mean.',
    formula: 'CCI = (TP - SMA(TP)) / (0.015 · MeanDev)',
    usage: 'Breakouts above +100 or below -100 often signal momentum thrusts or mean-reversion extremes.',
  },
  OBV: {
    title: 'On Balance Volume',
    shortTitle: 'OBV',
    category: 'Volume & Volatility',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v5',
    summary: 'Cumulative volume flow indicator adding volume on up closes and subtracting on down closes.',
    formula: 'OBVₜ = OBVₜ₋₁ + sign(Cₜ - Cₜ₋₁) · Volumeₜ',
    usage: 'Detect smart-money accumulation or distribution before price breaks out.',
  },
  WILLR: {
    title: 'Williams %R',
    shortTitle: 'Will %R',
    category: 'Oscillators',
    author: 'OpenTrade Built-in',
    pineVersion: 'Pine Script® v6',
    summary: 'Momentum oscillator scaled from 0 to -100 measuring close proximity to recent highs.',
    formula: '%R = -100 · (Hₙ - C) / (Hₙ - Lₙ)',
    usage: 'Readings above -20 are overbought; below -80 are oversold.',
  },
  PINE_SCRIPT: {
    title: 'Custom Pine Script Indicator',
    shortTitle: 'Pine',
    category: 'My Scripts',
    author: 'User Script',
    pineVersion: 'Pine v5 / v6 (OpenScript)',
    summary: 'Custom user-authored Pine Script v5/v6 indicator compiled and executed live on chart candles.',
    formula: 'Compiled via OpenScript Pine v5/v6 runtime',
    usage: 'Edit in Pine Editor or customize auto-discovered input.* parameters in Settings.',
  },
};

export function generateIndicatorPineSource(ind: IndicatorConfig): string {
  if (ind.type === 'PINE_SCRIPT' && ind.pineCode) {
    return ind.pineCode;
  }
  const p = ind.params;
  switch (ind.type) {
    case 'RSI':
      return `//@version=5
indicator(title="Relative Strength Index", shorttitle="RSI", format=format.price, precision=2)
rsiLengthInput = input.int(${p.period ?? 14}, minval=1, title="RSI Length")
rsiSourceInput = input.source(close, "Source")
maLengthInput = input.int(${ind.maOverlayPeriod ?? 14}, title="MA Length")

up = ta.rma(math.max(ta.change(rsiSourceInput), 0), rsiLengthInput)
down = ta.rma(-math.min(ta.change(rsiSourceInput), 0), rsiLengthInput)
rsi = down == 0 ? 100 : up == 0 ? 0 : 100 - (100 / (1 + up / down))
rsiMA = ta.sma(rsi, maLengthInput)

plot(rsi, "RSI", color=color.new(${JSON.stringify(ind.color)}, 0), linewidth=2)
plot(rsiMA, "RSI-based MA", color=color.yellow)
hline(70, "RSI Upper Band", color=#787B86)
hline(50, "RSI Middle Band", color=color.new(#787B86, 50))
hline(30, "RSI Lower Band", color=#787B86)`;
    case 'EMA':
      return `//@version=5
indicator(title="Moving Average Exponential", shorttitle="EMA", overlay=true)
len = input.int(${p.period ?? 20}, minval=1, title="Length")
src = input(close, title="Source")
out = ta.ema(src, len)
plot(out, title="EMA", color=${JSON.stringify(ind.color)}, linewidth=2)`;
    case 'SMA':
      return `//@version=5
indicator(title="Moving Average Simple", shorttitle="SMA", overlay=true)
len = input.int(${p.period ?? 20}, minval=1, title="Length")
src = input(close, title="Source")
out = ta.sma(src, len)
plot(out, title="SMA", color=${JSON.stringify(ind.color)}, linewidth=2)`;
    case 'BB':
      return `//@version=5
indicator(shorttitle="BB", title="Bollinger Bands", overlay=true)
length = input.int(${p.period ?? 20}, minval=1)
mult = input.float(${p.mult ?? 2}, minval=0.001, maxval=50, title="StdDev")
basis = ta.sma(close, length)
dev = mult * ta.stdev(close, length)
upper = basis + dev
lower = basis - dev
plot(basis, "Basis", color=${JSON.stringify(ind.secondaryColor ?? '#FF6D00')})
p1 = plot(upper, "Upper", color=${JSON.stringify(ind.color)})
p2 = plot(lower, "Lower", color=${JSON.stringify(ind.color)})
fill(p1, p2, title="Background", color=color.rgb(33, 150, 243, 95))`;
    case 'MACD':
      return `//@version=5
indicator(title="Moving Average Convergence Divergence", shorttitle="MACD")
fast_length = input.int(${p.fast ?? 12}, title="Fast Length")
slow_length = input.int(${p.slow ?? 26}, title="Slow Length")
signal_length = input.int(${p.signal ?? 9}, title="Signal Smoothing")
fast_ma = ta.ema(close, fast_length)
slow_ma = ta.ema(close, slow_length)
macd = fast_ma - slow_ma
signal = ta.ema(macd, signal_length)
hist = macd - signal
plot(hist, title="Histogram", style=plot.style_columns, color=(hist >= 0 ? #089981 : #F23645))
plot(macd, title="MACD", color=${JSON.stringify(ind.color)})
plot(signal, title="Signal", color=${JSON.stringify(ind.secondaryColor ?? '#FF6D00')})`;
    case 'SUPERTREND':
      return `//@version=5
indicator("SuperTrend", overlay=true)
atrPeriod = input.int(${p.period ?? 10}, "ATR Length")
factor = input.float(${p.mult ?? 3}, "Factor", step=0.1)
[supertrend, direction] = ta.supertrend(factor, atrPeriod)
plot(direction < 0 ? supertrend : na, "Up Trend", color=#089981, style=plot.style_linebr, linewidth=2)
plot(direction > 0 ? supertrend : na, "Down Trend", color=#F23645, style=plot.style_linebr, linewidth=2)`;
    case 'VWAP':
      return `//@version=5
indicator(title="Volume Weighted Average Price", shorttitle="VWAP", overlay=true)
vwapValue = ta.vwap(hlc3)
plot(vwapValue, title="VWAP", color=${JSON.stringify(ind.color)}, linewidth=2)`;
    case 'STOCH':
      return `//@version=5
indicator(title="Stochastic", shorttitle="Stoch", format=format.price, precision=2)
periodK = input.int(${p.k ?? 14}, title="%K Length", minval=1)
periodD = input.int(${p.d ?? 3}, title="%D Smoothing", minval=1)
k = ta.sma(ta.stoch(close, high, low, periodK), 1)
d = ta.sma(k, periodD)
plot(k, title="%K", color=${JSON.stringify(ind.color)})
plot(d, title="%D", color=${JSON.stringify(ind.secondaryColor ?? '#FF6D00')})
hline(80, "Upper Band", color=#787B86)
hline(20, "Lower Band", color=#787B86)`;
    default: {
      const meta = INDICATOR_SCRIPT_META[ind.type];
      const paramLines = Object.entries(p)
        .map(([k, v]) => `${k} = input.float(${v}, title="${k}")`)
        .join('\n');
      return `//@version=5
indicator(title="${meta.title}", shorttitle="${meta.shortTitle}", overlay=${ind.pane === 'main'})
${paramLines || '// Default built-in parameters'}
// Formula: ${meta.formula}
plot(close, title="${ind.name}", color=${JSON.stringify(ind.color)})`;
    }
  }
}

export function isIndicatorVisibleOnTimeframe(
  ind: IndicatorConfig,
  timeframe: Timeframe
): boolean {
  const rule = ind.visibilityRule;
  if (!rule || rule.mode === 'all' || !rule.refSeconds) return true;
  const currentSec = getTimeframeSeconds(timeframe);
  if (rule.mode === 'current_only') return currentSec === rule.refSeconds;
  if (rule.mode === 'current_and_below') return currentSec <= rule.refSeconds;
  if (rule.mode === 'current_and_above') return currentSec >= rule.refSeconds;
  return true;
}
