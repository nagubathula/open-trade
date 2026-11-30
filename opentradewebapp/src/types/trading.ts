export type AssetCategory =
  | 'crypto'
  | 'stocks'
  | 'funds'
  | 'futures'
  | 'indices'
  | 'forex'
  | 'commodities'
  | 'bonds'
  | 'economy'
  | 'options';

export type BuiltInTimeframe =
  | '1s'
  | '5s'
  | '15s'
  | '30s'
  | '1m'
  | '5m'
  | '15m'
  | '30m'
  | '1h'
  | '4h'
  | '1D'
  | '1W'
  | '1M';

// Supports both built-in intervals and any custom interval (e.g. '7m', '3m', '45m', '2h', '2D')
export type Timeframe = BuiltInTimeframe | (string & {});

export type ChartType =
  | 'bars'
  | 'candles'
  | 'hollow_candles'
  | 'volume_candles'
  | 'line'
  | 'line_with_markers'
  | 'step_line'
  | 'area'
  | 'hlc_area'
  | 'baseline'
  | 'columns'
  | 'high_low'
  | 'volume_footprint'
  | 'tpo'
  | 'session_volume_profile'
  | 'heikin_ashi'
  | 'renko'
  | 'line_break'
  | 'kagi'
  | 'point_and_figure'
  | 'range';

export type LayoutMode = string;

export type ThemeMode = 'dark' | 'light';

export type PriceScaleMode = 'normal' | 'log' | 'percentage';

export type DrawingToolType =
  | 'cursor'
  | 'dot'
  | 'arrow_cursor'
  | 'eraser'
  | 'trendline'
  | 'ray'
  | 'info_line'
  | 'extended_line'
  | 'horizontal_line'
  | 'horizontal_ray'
  | 'vertical_line'
  | 'cross_line'
  | 'parallel_channel'
  | 'fib_retracement'
  | 'fib_extension'
  | 'pitchfork'
  | 'xabcd'
  | 'head_and_shoulders'
  | 'elliott_wave'
  | 'brush'
  | 'highlighter'
  | 'arrow_line'
  | 'arrow_up'
  | 'arrow_down'
  | 'rectangle'
  | 'ellipse'
  | 'triangle'
  | 'text'
  | 'callout'
  | 'price_label'
  | 'flag_mark'
  | 'sticker'
  | 'long_position'
  | 'short_position'
  | 'forecast'
  | 'price_range'
  | 'date_range'
  | 'date_price_range'
  | 'measure'
  | 'zoom_in';

export type IndicatorType =
  | 'SMA'
  | 'EMA'
  | 'BB'
  | 'VWAP'
  | 'SUPERTREND'
  | 'ICHIMOKU'
  | 'PSAR'
  | 'PIVOTS'
  | 'DONCHIAN'
  | 'KELTNER'
  | 'VPVR'
  | 'AUTO_PATTERNS'
  | 'AUTO_SR'
  | 'VOLUME'
  | 'RSI'
  | 'MACD'
  | 'STOCH'
  | 'ATR'
  | 'ADX'
  | 'CCI'
  | 'OBV'
  | 'WILLR'
  | 'PINE_SCRIPT';

export interface SymbolInfo {
  symbol: string;
  displaySymbol?: string;
  name: string;
  exchange: string;
  category: AssetCategory;
  basePrice: number;
  decimals: number;
  volatility: number;
  avgVolume: number;
  marketCap: string;
  sector: string;
  color: string;
  binanceSymbol?: string;
  yahooSymbol?: string;
  tvSymbol?: string;
  cnbcSymbol?: string;
  nasdaqAssetClass?: 'stocks' | 'etf' | 'index';
  peRatio?: string;
  divYield?: string;
  logoUrl?: string;
  logoUrl2?: string;
  sourceLogoUrl?: string;
  rawType?: string;
  typespecs?: string[];
  currencyCode?: string;
  country?: string;
}

export interface TickerQuote {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePercent: number;
  volume: number;
  bid: number;
  ask: number;
  direction: 'up' | 'down' | 'neutral';
  updatedAt: number;
}

export interface Candle {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type IndicatorScalePin = 'right' | 'left' | 'none';

export interface IndicatorVisibilityRule {
  mode: 'all' | 'current_and_below' | 'current_and_above' | 'current_only';
  refSeconds?: number;
  refLabel?: string;
}

export interface SavedPineScript {
  id: string;
  name: string;
  code: string;
  kind: 'indicator' | 'strategy';
  overlay: boolean;
  version: 5 | 6;
  updatedAt: number;
}

export interface IndicatorConfig {
  id: string;
  type: IndicatorType;
  name: string;
  pane: 'main' | 'sub';
  visible: boolean;
  color: string;
  secondaryColor?: string;
  params: Record<string, number>;
  scale?: IndicatorScalePin;
  visibilityRule?: IndicatorVisibilityRule;
  maOverlayPeriod?: number; // Optional smoothing MA drawn on top of sub-pane indicator (e.g. RSI MA)
  // Custom Pine Script v5/v6 indicator fields
  pineCode?: string;
  scriptId?: string;
  pineInputs?: Record<string, number | boolean | string>;
  pineVersion?: 5 | 6;
}

export interface DrawingPoint {
  time: number; // Unix timestamp in seconds
  price: number;
}

export interface DrawingObject {
  id: string;
  symbol: string;
  paneId?: string; // Used when Drawing Sync is OFF to scope drawing to one chart pane
  type: DrawingToolType;
  points: DrawingPoint[];
  color: string;
  fillColor?: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  text?: string;
  locked: boolean;
  visible: boolean;
  createdAt: number;
  // For Long/Short position tools
  targetPrice?: number;
  stopPrice?: number;
}

export type AlertCondition =
  | 'crossing'
  | 'crossing_up'
  | 'crossing_down'
  | 'greater_than'
  | 'less_than';

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: AlertCondition;
  price: number;
  name: string;
  message: string;
  webhookUrl?: string;
  playSound?: boolean;
  active: boolean;
  triggered: boolean;
  triggeredAt?: number;
  createdAt: number;
}

export interface Position {
  id: string;
  symbol: string;
  side: 'long' | 'short';
  qty: number;
  entryPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  openedAt: number;
}

export interface Order {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: 'market' | 'limit' | 'stop';
  qty: number;
  price: number;
  stopLoss?: number;
  takeProfit?: number;
  status: 'working' | 'filled' | 'cancelled';
  createdAt: number;
}

export interface ClosedTrade {
  id: string;
  symbol: string;
  side: 'long' | 'short';
  qty: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  pnlPercent: number;
  openedAt: number;
  closedAt: number;
}

export interface ChartSettings {
  upColor: string;
  downColor: string;
  wickUpColor: string;
  wickDownColor: string;
  showGrid: boolean;
  showWatermark: boolean;
  showVolume: boolean;
  showCountdown?: boolean;
  showBuySellButtons: boolean;
  showCrosshair: boolean;
  showOHLC: boolean;
  showPositionsOnChart: boolean;
  showAlertsOnChart: boolean;
  magnetMode: boolean;
  magnetStrength?: 'weak' | 'strong';
  stayInDrawingMode: boolean;
  lockAllDrawings: boolean;
  hideAllDrawings: boolean;
  hideAllIndicators?: boolean;
}

export interface CrosshairData {
  time: number | null;
  candle: Candle | null;
  price: number | null;
  indicatorValues: Record<string, Record<string, number | null>>;
}

export interface BacktestTrade {
  id: number;
  side: 'Long' | 'Short';
  entryTime: number;
  entryPrice: number;
  exitTime: number;
  exitPrice: number;
  pnl: number;
  pnlPercent: number;
  cumulativePnl: number;
}

export interface BacktestResult {
  strategyName: string;
  netProfit: number;
  netProfitPercent: number;
  buyAndHoldPercent: number;
  sharpeRatio: number;
  sortinoRatio: number;
  largestWin: number;
  largestLoss: number;
  maxConsecutiveWins: number;
  maxConsecutiveLosses: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  profitFactor: number;
  maxDrawdown: number;
  maxDrawdownPercent: number;
  avgTrade: number;
  equityCurve: { time: number; value: number }[];
  trades: BacktestTrade[];
  markers: {
    time: number;
    position: 'belowBar' | 'aboveBar';
    color: string;
    shape: 'arrowUp' | 'arrowDown';
    text: string;
  }[];
}

export interface ToastNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  createdAt: number;
}

export type RightPanelTab =
  | 'watchlist'
  | 'options'
  | 'alerts'
  | 'data_window'
  | 'hotlists'
  | 'order_panel'
  | 'dom'
  | 'calendar'
  | 'journal'
  | 'object_tree';

export interface OptionContract {
  contractSymbol: string;
  side: 'call' | 'put';
  strike: number;
  expiry: string; // YYYY-MM-DD
  iv: number; // Percentage, e.g. 14.69 for 14.69%
  volume: number;
  openInterest: number;
  oiChange: number; // Signed intraday change in OI (+ buildup, - unwinding)
  volOiRatio: number;
  lastPrice: number;
  change: number;
  changePercent: number;
  bid: number;
  ask: number;
  theoPrice: number;
  intrinsic: number;
  extrinsic: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  inTheMoney: boolean;
}

export interface OptionStrikeRow {
  strike: number;
  call: OptionContract;
  put: OptionContract;
}

export interface OptionExpirationGroup {
  expiry: string; // YYYY-MM-DD
  label: string; // e.g. "December 1" or "January 25, 2027"
  dte: number;
  isWeekly: boolean;
  isMonthly: boolean;
  isQuarterly: boolean;
  atmIv: number;
  maxCallOi: number;
  maxPutOi: number;
  totalCallOi: number;
  totalPutOi: number;
  totalCallVolume: number;
  totalPutVolume: number;
  pcrOi: number;
  pcrVol: number;
  maxPain: number;
  expectedMove: number;
  strikes: OptionStrikeRow[];
}

export interface OptionChainResponse {
  symbol: string;
  displaySymbol: string;
  name: string;
  exchange: string;
  currency: string;
  spotPrice: number;
  spotChange: number;
  spotChangePercent: number;
  marketStatus: 'open' | 'closed';
  source: 'cboe' | 'nse' | 'deribit' | 'tradingview' | 'model';
  isLive: boolean;
  lotSize: number;
  strikeStep: number;
  updatedAt: number;
  expirations: OptionExpirationGroup[];
}

export interface OptionStrategyLeg {
  id: string;
  side: 'call' | 'put';
  action: 'buy' | 'sell';
  strike: number;
  expiry: string;
  expiryLabel: string;
  dte: number;
  qty: number;
  premium: number;
  iv: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface OiProfileSettings {
  enabled: boolean;
  syncAcrossCharts: boolean;
  metric: 'oi' | 'oi_change' | 'volume';
  selectedExpiry: string; // '' means nearest expiration
  strikeRange: number; // 0 = auto visible range, or 6 / 10 / 15 / 20
  barLengthCandles: number; // Max bar length measured in candle bar counts (e.g. 5..120)
  callColor: string; // Hex color for Call OI / Resistance bars
  putColor: string; // Hex color for Put OI / Support bars
  showKeyLevels: boolean;
  showLabels: boolean;
  opacity: number; // 0.35 - 0.95
}

export type BottomPanelTab =
  | 'screener'
  | 'heatmap'
  | 'pine_editor'
  | 'strategy_tester'
  | 'trading_panel';

export interface JournalNote {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  price: number;
  title: string;
  body: string;
  bias: 'bullish' | 'bearish' | 'neutral';
  createdAt: number;
}

export interface SavedLayout {
  id: string;
  name: string;
  layoutMode: LayoutMode;
  panes: ChartPaneConfig[];
  indicators: IndicatorConfig[];
  savedAt: number;
}

export interface ChartPaneConfig {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  chartType: ChartType;
}
