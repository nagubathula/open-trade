import { SymbolInfo } from '@/types/trading';

export const SYMBOLS: SymbolInfo[] = [
  // CRYPTO
  {
    symbol: 'BTCUSD',
    name: 'Bitcoin / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 59190,
    decimals: 2,
    volatility: 0.018,
    avgVolume: 28450,
    marketCap: '$1.18T',
    sector: 'Layer 1 Crypto',
    color: '#F7931A',
    binanceSymbol: 'BTCUSDT',
    yahooSymbol: 'BTC-USD',
  },
  {
    symbol: 'ETHUSD',
    name: 'Ethereum / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 1640,
    decimals: 2,
    volatility: 0.022,
    avgVolume: 245000,
    marketCap: '$198B',
    sector: 'Smart Contracts',
    color: '#627EEA',
    binanceSymbol: 'ETHUSDT',
    yahooSymbol: 'ETH-USD',
  },
  {
    symbol: 'SOLUSD',
    name: 'Solana / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 138,
    decimals: 2,
    volatility: 0.031,
    avgVolume: 3820000,
    marketCap: '$70B',
    sector: 'Layer 1 Crypto',
    color: '#14F195',
    binanceSymbol: 'SOLUSDT',
    yahooSymbol: 'SOL-USD',
  },
  {
    symbol: 'BNBUSD',
    name: 'BNB / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 590,
    decimals: 2,
    volatility: 0.019,
    avgVolume: 312000,
    marketCap: '$85B',
    sector: 'Exchange Token',
    color: '#F3BA2F',
    binanceSymbol: 'BNBUSDT',
    yahooSymbol: 'BNB-USD',
  },
  {
    symbol: 'XRPUSD',
    name: 'XRP / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 1.48,
    decimals: 4,
    volatility: 0.032,
    avgVolume: 980000000,
    marketCap: '$84B',
    sector: 'Payments',
    color: '#23292F',
    binanceSymbol: 'XRPUSDT',
    yahooSymbol: 'XRP-USD',
  },
  {
    symbol: 'DOGEUSD',
    name: 'Dogecoin / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 0.18,
    decimals: 4,
    volatility: 0.038,
    avgVolume: 2450000000,
    marketCap: '$27B',
    sector: 'Meme Coin',
    color: '#C2A633',
    binanceSymbol: 'DOGEUSDT',
    yahooSymbol: 'DOGE-USD',
  },
  {
    symbol: 'ADAUSD',
    name: 'Cardano / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 0.65,
    decimals: 4,
    volatility: 0.032,
    avgVolume: 420000000,
    marketCap: '$23B',
    sector: 'Layer 1 Crypto',
    color: '#0033AD',
    binanceSymbol: 'ADAUSDT',
    yahooSymbol: 'ADA-USD',
  },
  {
    symbol: 'AVAXUSD',
    name: 'Avalanche / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 24,
    decimals: 2,
    volatility: 0.033,
    avgVolume: 5120000,
    marketCap: '$10B',
    sector: 'Layer 1 Crypto',
    color: '#E84142',
    binanceSymbol: 'AVAXUSDT',
    yahooSymbol: 'AVAX-USD',
  },
  {
    symbol: 'LINKUSD',
    name: 'Chainlink / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 15,
    decimals: 2,
    volatility: 0.028,
    avgVolume: 14200000,
    marketCap: '$9.5B',
    sector: 'Oracle Network',
    color: '#375BD2',
    binanceSymbol: 'LINKUSDT',
    yahooSymbol: 'LINK-USD',
  },
  {
    symbol: 'SUIUSD',
    name: 'Sui / U.S. Dollar',
    exchange: 'BINANCE',
    category: 'crypto',
    basePrice: 2.4,
    decimals: 4,
    volatility: 0.04,
    avgVolume: 92000000,
    marketCap: '$7.8B',
    sector: 'Layer 1 Crypto',
    color: '#4DA2FF',
    binanceSymbol: 'SUIUSDT',
    yahooSymbol: 'SUI-USD',
  },

  // US MEGA-CAP & POPULAR STOCKS
  {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 358.54,
    decimals: 2,
    volatility: 0.011,
    avgVolume: 48200000,
    marketCap: '$5.21T',
    sector: 'Electronic Technology',
    color: '#A2AAAD',
    yahooSymbol: 'AAPL',
    tvSymbol: 'NASDAQ:AAPL',
    cnbcSymbol: 'AAPL',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 492.85,
    decimals: 2,
    volatility: 0.012,
    avgVolume: 21500000,
    marketCap: '$3.66T',
    sector: 'Technology Services',
    color: '#00A4EF',
    yahooSymbol: 'MSFT',
    tvSymbol: 'NASDAQ:MSFT',
    cnbcSymbol: 'MSFT',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 150.49,
    decimals: 2,
    volatility: 0.025,
    avgVolume: 185000000,
    marketCap: '$3.63T',
    sector: 'Semiconductors',
    color: '#76B900',
    yahooSymbol: 'NVDA',
    tvSymbol: 'NASDAQ:NVDA',
    cnbcSymbol: 'NVDA',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'GOOGL',
    name: 'Alphabet Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 274.96,
    decimals: 2,
    volatility: 0.014,
    avgVolume: 26300000,
    marketCap: '$3.35T',
    sector: 'Technology Services',
    color: '#4285F4',
    yahooSymbol: 'GOOGL',
    tvSymbol: 'NASDAQ:GOOGL',
    cnbcSymbol: 'GOOGL',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'AMZN',
    name: 'Amazon.com, Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 254.12,
    decimals: 2,
    volatility: 0.015,
    avgVolume: 38900000,
    marketCap: '$2.68T',
    sector: 'Retail Trade',
    color: '#FF9900',
    yahooSymbol: 'AMZN',
    tvSymbol: 'NASDAQ:AMZN',
    cnbcSymbol: 'AMZN',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'META',
    name: 'Meta Platforms, Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 628.96,
    decimals: 2,
    volatility: 0.017,
    avgVolume: 13200000,
    marketCap: '$1.59T',
    sector: 'Technology Services',
    color: '#0668E1',
    yahooSymbol: 'META',
    tvSymbol: 'NASDAQ:META',
    cnbcSymbol: 'META',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'TSLA',
    name: 'Tesla, Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 400.0,
    decimals: 2,
    volatility: 0.028,
    avgVolume: 82400000,
    marketCap: '$1.28T',
    sector: 'Motor Vehicles',
    color: '#CC0000',
    yahooSymbol: 'TSLA',
    tvSymbol: 'NASDAQ:TSLA',
    cnbcSymbol: 'TSLA',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'AVGO',
    name: 'Broadcom Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 245,
    decimals: 2,
    volatility: 0.022,
    avgVolume: 24000000,
    marketCap: '$1.14T',
    sector: 'Semiconductors',
    color: '#CC092F',
    yahooSymbol: 'AVGO',
    tvSymbol: 'NASDAQ:AVGO',
    cnbcSymbol: 'AVGO',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'AMD',
    name: 'Advanced Micro Devices, Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 424.54,
    decimals: 2,
    volatility: 0.023,
    avgVolume: 44100000,
    marketCap: '$688B',
    sector: 'Semiconductors',
    color: '#ED1C24',
    yahooSymbol: 'AMD',
    tvSymbol: 'NASDAQ:AMD',
    cnbcSymbol: 'AMD',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'JPM',
    name: 'JPMorgan Chase & Co.',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 270,
    decimals: 2,
    volatility: 0.012,
    avgVolume: 9800000,
    marketCap: '$760B',
    sector: 'Finance',
    color: '#117ACA',
    yahooSymbol: 'JPM',
    tvSymbol: 'NYSE:JPM',
    cnbcSymbol: 'JPM',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'V',
    name: 'Visa Inc.',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 340,
    decimals: 2,
    volatility: 0.01,
    avgVolume: 6400000,
    marketCap: '$660B',
    sector: 'Finance',
    color: '#1A1F71',
    yahooSymbol: 'V',
    tvSymbol: 'NYSE:V',
    cnbcSymbol: 'V',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'WMT',
    name: 'Walmart Inc.',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 100,
    decimals: 2,
    volatility: 0.011,
    avgVolume: 16200000,
    marketCap: '$800B',
    sector: 'Retail Trade',
    color: '#0071CE',
    yahooSymbol: 'WMT',
    tvSymbol: 'NYSE:WMT',
    cnbcSymbol: 'WMT',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'LLY',
    name: 'Eli Lilly and Company',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 880,
    decimals: 2,
    volatility: 0.018,
    avgVolume: 3500000,
    marketCap: '$830B',
    sector: 'Health Technology',
    color: '#D52B1E',
    yahooSymbol: 'LLY',
    tvSymbol: 'NYSE:LLY',
    cnbcSymbol: 'LLY',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'ORCL',
    name: 'Oracle Corporation',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 195,
    decimals: 2,
    volatility: 0.017,
    avgVolume: 11200000,
    marketCap: '$540B',
    sector: 'Technology Services',
    color: '#F80000',
    yahooSymbol: 'ORCL',
    tvSymbol: 'NYSE:ORCL',
    cnbcSymbol: 'ORCL',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'PLTR',
    name: 'Palantir Technologies Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 115,
    decimals: 2,
    volatility: 0.032,
    avgVolume: 65000000,
    marketCap: '$265B',
    sector: 'Technology Services',
    color: '#5B6270',
    yahooSymbol: 'PLTR',
    tvSymbol: 'NASDAQ:PLTR',
    cnbcSymbol: 'PLTR',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'NFLX',
    name: 'Netflix, Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 60.93,
    decimals: 2,
    volatility: 0.018,
    avgVolume: 21680000,
    marketCap: '$260B',
    sector: 'Entertainment',
    color: '#E50914',
    yahooSymbol: 'NFLX',
    tvSymbol: 'NASDAQ:NFLX',
    cnbcSymbol: 'NFLX',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'COIN',
    name: 'Coinbase Global, Inc.',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 107.04,
    decimals: 2,
    volatility: 0.036,
    avgVolume: 14800000,
    marketCap: '$27B',
    sector: 'Finance',
    color: '#0052FF',
    yahooSymbol: 'COIN',
    tvSymbol: 'NASDAQ:COIN',
    cnbcSymbol: 'COIN',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'UBER',
    name: 'Uber Technologies, Inc.',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 82,
    decimals: 2,
    volatility: 0.02,
    avgVolume: 19500000,
    marketCap: '$172B',
    sector: 'Transportation',
    color: '#276EF1',
    yahooSymbol: 'UBER',
    tvSymbol: 'NYSE:UBER',
    cnbcSymbol: 'UBER',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'CRM',
    name: 'Salesforce, Inc.',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 320,
    decimals: 2,
    volatility: 0.017,
    avgVolume: 6800000,
    marketCap: '$308B',
    sector: 'Technology Services',
    color: '#00A1E0',
    yahooSymbol: 'CRM',
    tvSymbol: 'NYSE:CRM',
    cnbcSymbol: 'CRM',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'INTC',
    name: 'Intel Corporation',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 28,
    decimals: 2,
    volatility: 0.026,
    avgVolume: 58000000,
    marketCap: '$120B',
    sector: 'Semiconductors',
    color: '#0071C5',
    yahooSymbol: 'INTC',
    tvSymbol: 'NASDAQ:INTC',
    cnbcSymbol: 'INTC',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'DIS',
    name: 'The Walt Disney Company',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 115,
    decimals: 2,
    volatility: 0.015,
    avgVolume: 9600000,
    marketCap: '$208B',
    sector: 'Entertainment',
    color: '#113CCF',
    yahooSymbol: 'DIS',
    tvSymbol: 'NYSE:DIS',
    cnbcSymbol: 'DIS',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'BA',
    name: 'The Boeing Company',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 185,
    decimals: 2,
    volatility: 0.021,
    avgVolume: 8200000,
    marketCap: '$138B',
    sector: 'Aerospace',
    color: '#0039A6',
    yahooSymbol: 'BA',
    tvSymbol: 'NYSE:BA',
    cnbcSymbol: 'BA',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'TSM',
    name: 'Taiwan Semiconductor Mfg.',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 215,
    decimals: 2,
    volatility: 0.021,
    avgVolume: 14500000,
    marketCap: '$1.11T',
    sector: 'Semiconductors',
    color: '#E11D48',
    yahooSymbol: 'TSM',
    tvSymbol: 'NYSE:TSM',
    cnbcSymbol: 'TSM',
    nasdaqAssetClass: 'stocks',
  },
  {
    symbol: 'BABA',
    name: 'Alibaba Group Holding Ltd.',
    exchange: 'NYSE',
    category: 'stocks',
    basePrice: 120,
    decimals: 2,
    volatility: 0.024,
    avgVolume: 18500000,
    marketCap: '$285B',
    sector: 'Retail Trade',
    color: '#FF6A00',
    yahooSymbol: 'BABA',
    tvSymbol: 'NYSE:BABA',
    cnbcSymbol: 'BABA',
    nasdaqAssetClass: 'stocks',
  },

  // POPULAR US ETFs
  {
    symbol: 'SPY',
    name: 'SPDR S&P 500 ETF Trust',
    exchange: 'AMEX',
    category: 'stocks',
    basePrice: 716.7,
    decimals: 2,
    volatility: 0.008,
    avgVolume: 73000000,
    marketCap: 'ETF',
    sector: 'Index ETF',
    color: '#10B981',
    yahooSymbol: 'SPY',
    tvSymbol: 'AMEX:SPY',
    cnbcSymbol: 'SPY',
    nasdaqAssetClass: 'etf',
  },
  {
    symbol: 'QQQ',
    name: 'Invesco QQQ Trust (Nasdaq 100)',
    exchange: 'NASDAQ',
    category: 'stocks',
    basePrice: 590,
    decimals: 2,
    volatility: 0.011,
    avgVolume: 42000000,
    marketCap: 'ETF',
    sector: 'Tech ETF',
    color: '#3B82F6',
    yahooSymbol: 'QQQ',
    tvSymbol: 'NASDAQ:QQQ',
    cnbcSymbol: 'QQQ',
    nasdaqAssetClass: 'etf',
  },

  // INDIA NSE BLUE-CHIP STOCKS & INDICES (NIFTY 50, BANKNIFTY, SENSEX)
  {
    symbol: 'NIFTY',
    name: 'NIFTY 50 Index (India)',
    exchange: 'NSE',
    category: 'indices',
    basePrice: 25607.2,
    decimals: 2,
    volatility: 0.009,
    avgVolume: 316493318,
    marketCap: 'Index',
    sector: 'India Broad Market',
    color: '#FF9933',
    yahooSymbol: '^NSEI',
    tvSymbol: 'NSE:NIFTY',
    cnbcSymbol: '.NSEI',
  },
  {
    symbol: 'BANKNIFTY',
    name: 'NIFTY Bank Index (India)',
    exchange: 'NSE',
    category: 'indices',
    basePrice: 63040.9,
    decimals: 2,
    volatility: 0.012,
    avgVolume: 274246610,
    marketCap: 'Index',
    sector: 'India Banking Index',
    color: '#138808',
    yahooSymbol: '^NSEBANK',
    tvSymbol: 'NSE:BANKNIFTY',
    cnbcSymbol: '.NSEBANK',
  },
  {
    symbol: 'SENSEX',
    name: 'BSE SENSEX 30 Index (India)',
    exchange: 'BSE',
    category: 'indices',
    basePrice: 83339.26,
    decimals: 2,
    volatility: 0.009,
    avgVolume: 11811599,
    marketCap: 'Index',
    sector: 'India Blue Chip Index',
    color: '#2962FF',
    yahooSymbol: '^BSESN',
    tvSymbol: 'BSE:SENSEX',
    cnbcSymbol: '.BSESN',
  },
  {
    symbol: 'RELIANCE.NS',
    name: 'Reliance Industries Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 1382.6,
    decimals: 2,
    volatility: 0.014,
    avgVolume: 12173225,
    marketCap: '₹18.7T',
    sector: 'Energy Minerals',
    color: '#00529B',
    yahooSymbol: 'RELIANCE.NS',
    tvSymbol: 'NSE:RELIANCE',
    cnbcSymbol: 'RELIANCE-IN',
  },
  {
    symbol: 'TCS.NS',
    name: 'Tata Consultancy Services Ltd.',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 2572.5,
    decimals: 2,
    volatility: 0.012,
    avgVolume: 2800000,
    marketCap: '₹9.3T',
    sector: 'IT Services',
    color: '#5F259F',
    yahooSymbol: 'TCS.NS',
    tvSymbol: 'NSE:TCS',
    cnbcSymbol: 'TCS-IN',
  },
  {
    symbol: 'HDFCBANK.NS',
    name: 'HDFC Bank Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 857.25,
    decimals: 2,
    volatility: 0.012,
    avgVolume: 32950848,
    marketCap: '₹13.2T',
    sector: 'Banking',
    color: '#004C8F',
    yahooSymbol: 'HDFCBANK.NS',
    tvSymbol: 'NSE:HDFCBANK',
    cnbcSymbol: 'HDFCBANK-IN',
  },
  {
    symbol: 'ICICIBANK.NS',
    name: 'ICICI Bank Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 1593.4,
    decimals: 2,
    volatility: 0.013,
    avgVolume: 8937833,
    marketCap: '₹11.5T',
    sector: 'Banking',
    color: '#F37021',
    yahooSymbol: 'ICICIBANK.NS',
    tvSymbol: 'NSE:ICICIBANK',
    cnbcSymbol: 'ICICIBANK-IN',
  },
  {
    symbol: 'BHARTIARTL.NS',
    name: 'Bharti Airtel Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 2067.9,
    decimals: 2,
    volatility: 0.014,
    avgVolume: 3626984,
    marketCap: '₹12.9T',
    sector: 'Communications',
    color: '#E40000',
    yahooSymbol: 'BHARTIARTL.NS',
    tvSymbol: 'NSE:BHARTIARTL',
    cnbcSymbol: 'BHARTIARTL-IN',
  },
  {
    symbol: 'INFY.NS',
    name: 'Infosys Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 1151.3,
    decimals: 2,
    volatility: 0.014,
    avgVolume: 7400000,
    marketCap: '₹4.8T',
    sector: 'IT Services',
    color: '#007CC3',
    yahooSymbol: 'INFY.NS',
    tvSymbol: 'NSE:INFY',
    cnbcSymbol: 'INFY-IN',
  },
  {
    symbol: 'SBIN.NS',
    name: 'State Bank of India',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 1123.9,
    decimals: 2,
    volatility: 0.016,
    avgVolume: 14500000,
    marketCap: '₹10.0T',
    sector: 'Banking',
    color: '#280071',
    yahooSymbol: 'SBIN.NS',
    tvSymbol: 'NSE:SBIN',
    cnbcSymbol: 'SBIN-IN',
  },
  {
    symbol: 'ITC.NS',
    name: 'ITC Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 304.7,
    decimals: 2,
    volatility: 0.012,
    avgVolume: 12400000,
    marketCap: '₹3.8T',
    sector: 'Consumer Non-Durables',
    color: '#005A9C',
    yahooSymbol: 'ITC.NS',
    tvSymbol: 'NSE:ITC',
    cnbcSymbol: 'ITC-IN',
  },
  {
    symbol: 'LT.NS',
    name: 'Larsen & Toubro Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 3650,
    decimals: 2,
    volatility: 0.015,
    avgVolume: 2400000,
    marketCap: '₹5.0T',
    sector: 'Industrial Services',
    color: '#003A70',
    yahooSymbol: 'LT.NS',
    tvSymbol: 'NSE:LT',
    cnbcSymbol: 'LT-IN',
  },
  {
    symbol: 'BAJFINANCE.NS',
    name: 'Bajaj Finance Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 7400,
    decimals: 2,
    volatility: 0.018,
    avgVolume: 1650000,
    marketCap: '₹4.6T',
    sector: 'Finance',
    color: '#0072BC',
    yahooSymbol: 'BAJFINANCE.NS',
    tvSymbol: 'NSE:BAJFINANCE',
    cnbcSymbol: 'BAJFINANCE-IN',
  },
  {
    symbol: 'SUNPHARMA.NS',
    name: 'Sun Pharmaceutical Industries',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 1820,
    decimals: 2,
    volatility: 0.013,
    avgVolume: 2100000,
    marketCap: '₹4.3T',
    sector: 'Pharmaceuticals',
    color: '#F58220',
    yahooSymbol: 'SUNPHARMA.NS',
    tvSymbol: 'NSE:SUNPHARMA',
    cnbcSymbol: 'SUNPHARMA-IN',
  },
  {
    symbol: 'KOTAKBANK.NS',
    name: 'Kotak Mahindra Bank Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 1920,
    decimals: 2,
    volatility: 0.013,
    avgVolume: 3800000,
    marketCap: '₹3.8T',
    sector: 'Banking',
    color: '#ED1C24',
    yahooSymbol: 'KOTAKBANK.NS',
    tvSymbol: 'NSE:KOTAKBANK',
    cnbcSymbol: 'KOTAKBANK-IN',
  },
  {
    symbol: 'AXISBANK.NS',
    name: 'Axis Bank Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 1210,
    decimals: 2,
    volatility: 0.014,
    avgVolume: 7200000,
    marketCap: '₹3.7T',
    sector: 'Banking',
    color: '#97144D',
    yahooSymbol: 'AXISBANK.NS',
    tvSymbol: 'NSE:AXISBANK',
    cnbcSymbol: 'AXISBANK-IN',
  },
  {
    symbol: 'MARUTI.NS',
    name: 'Maruti Suzuki India Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 12600,
    decimals: 2,
    volatility: 0.014,
    avgVolume: 480000,
    marketCap: '₹3.9T',
    sector: 'Motor Vehicles',
    color: '#1C3E94',
    yahooSymbol: 'MARUTI.NS',
    tvSymbol: 'NSE:MARUTI',
    cnbcSymbol: 'MARUTI-IN',
  },
  {
    symbol: 'TATASTEEL.NS',
    name: 'Tata Steel Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 165,
    decimals: 2,
    volatility: 0.019,
    avgVolume: 34000000,
    marketCap: '₹2.0T',
    sector: 'Metals & Mining',
    color: '#005A9C',
    yahooSymbol: 'TATASTEEL.NS',
    tvSymbol: 'NSE:TATASTEEL',
    cnbcSymbol: 'TATASTEEL-IN',
  },
  {
    symbol: 'ADANIENT.NS',
    name: 'Adani Enterprises Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 2850,
    decimals: 2,
    volatility: 0.024,
    avgVolume: 2100000,
    marketCap: '₹3.2T',
    sector: 'Conglomerates',
    color: '#0B63B6',
    yahooSymbol: 'ADANIENT.NS',
    tvSymbol: 'NSE:ADANIENT',
    cnbcSymbol: 'ADANIENT-IN',
  },
  {
    symbol: 'WIPRO.NS',
    name: 'Wipro Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 310,
    decimals: 2,
    volatility: 0.015,
    avgVolume: 11200000,
    marketCap: '₹3.2T',
    sector: 'IT Services',
    color: '#7C3AED',
    yahooSymbol: 'WIPRO.NS',
    tvSymbol: 'NSE:WIPRO',
    cnbcSymbol: 'WIPRO-IN',
  },
  {
    symbol: 'HAL.NS',
    name: 'Hindustan Aeronautics Ltd.',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 4450,
    decimals: 2,
    volatility: 0.022,
    avgVolume: 1950000,
    marketCap: '₹2.9T',
    sector: 'Aerospace & Defense',
    color: '#2563EB',
    yahooSymbol: 'HAL.NS',
    tvSymbol: 'NSE:HAL',
    cnbcSymbol: 'HAL-IN',
  },
  {
    symbol: 'TITAN.NS',
    name: 'Titan Company Limited',
    exchange: 'NSE',
    category: 'stocks',
    basePrice: 3580,
    decimals: 2,
    volatility: 0.015,
    avgVolume: 1350000,
    marketCap: '₹3.1T',
    sector: 'Consumer Durables',
    color: '#0F766E',
    yahooSymbol: 'TITAN.NS',
    tvSymbol: 'NSE:TITAN',
    cnbcSymbol: 'TITAN-IN',
  },

  // GLOBAL INDICES
  {
    symbol: 'SPX',
    name: 'S&P 500 Index',
    exchange: 'SP',
    category: 'indices',
    basePrice: 7297.49,
    decimals: 2,
    volatility: 0.007,
    avgVolume: 3900000000,
    marketCap: 'Index',
    sector: 'US Broad Market',
    color: '#2962FF',
    yahooSymbol: '^GSPC',
    tvSymbol: 'SP:SPX',
    cnbcSymbol: '.SPX',
    nasdaqAssetClass: 'index',
  },
  {
    symbol: 'NDX',
    name: 'Nasdaq 100 Index',
    exchange: 'NASDAQ',
    category: 'indices',
    basePrice: 26726.39,
    decimals: 2,
    volatility: 0.01,
    avgVolume: 1850000000,
    marketCap: 'Index',
    sector: 'US Tech Index',
    color: '#00B4D8',
    yahooSymbol: '^NDX',
    tvSymbol: 'NASDAQ:NDX',
    cnbcSymbol: '.NDX',
    nasdaqAssetClass: 'index',
  },
  {
    symbol: 'DJI',
    name: 'Dow Jones Industrial Average',
    exchange: 'DJ',
    category: 'indices',
    basePrice: 50774.94,
    decimals: 2,
    volatility: 0.006,
    avgVolume: 420000000,
    marketCap: 'Index',
    sector: 'US Blue Chip',
    color: '#3B82F6',
    yahooSymbol: '^DJI',
    tvSymbol: 'DJ:DJI',
    cnbcSymbol: '.DJI',
    nasdaqAssetClass: 'index',
  },
  {
    symbol: 'VIX',
    name: 'CBOE Volatility Index',
    exchange: 'TVC',
    category: 'indices',
    basePrice: 23.81,
    decimals: 2,
    volatility: 0.04,
    avgVolume: 1200000,
    marketCap: 'Index',
    sector: 'Volatility',
    color: '#EF4444',
    yahooSymbol: '^VIX',
    tvSymbol: 'TVC:VIX',
    cnbcSymbol: '.VIX',
    nasdaqAssetClass: 'index',
  },

  // FOREX
  {
    symbol: 'EURUSD',
    name: 'Euro / U.S. Dollar',
    exchange: 'FX',
    category: 'forex',
    basePrice: 1.09325,
    decimals: 5,
    volatility: 0.0038,
    avgVolume: 185000,
    marketCap: 'FX Major',
    sector: 'Currency Pair',
    color: '#2563EB',
    yahooSymbol: 'EURUSD=X',
    tvSymbol: 'FX:EURUSD',
    cnbcSymbol: 'EUR=',
  },
  {
    symbol: 'GBPUSD',
    name: 'British Pound / U.S. Dollar',
    exchange: 'FX',
    category: 'forex',
    basePrice: 1.30951,
    decimals: 5,
    volatility: 0.0044,
    avgVolume: 142000,
    marketCap: 'FX Major',
    sector: 'Currency Pair',
    color: '#7C3AED',
    yahooSymbol: 'GBPUSD=X',
    tvSymbol: 'FX:GBPUSD',
    cnbcSymbol: 'GBP=',
  },
  {
    symbol: 'USDJPY',
    name: 'U.S. Dollar / Japanese Yen',
    exchange: 'FX',
    category: 'forex',
    basePrice: 159.566,
    decimals: 3,
    volatility: 0.0052,
    avgVolume: 164000,
    marketCap: 'FX Major',
    sector: 'Currency Pair',
    color: '#DC2626',
    yahooSymbol: 'USDJPY=X',
    tvSymbol: 'FX:USDJPY',
    cnbcSymbol: 'JPY=',
  },

  // COMMODITIES
  {
    symbol: 'XAUUSD',
    name: 'Gold Spot / U.S. Dollar',
    exchange: 'COMEX',
    category: 'commodities',
    basePrice: 3653.6,
    decimals: 2,
    volatility: 0.0085,
    avgVolume: 194000,
    marketCap: 'Precious Metal',
    sector: 'Commodities',
    color: '#EAB308',
    yahooSymbol: 'GC=F',
    tvSymbol: 'TVC:GOLD',
    cnbcSymbol: '@GC.1',
  },
  {
    symbol: 'USOIL',
    name: 'WTI Crude Oil',
    exchange: 'NYMEX',
    category: 'commodities',
    basePrice: 83.08,
    decimals: 2,
    volatility: 0.017,
    avgVolume: 312000,
    marketCap: 'Energy',
    sector: 'Commodities',
    color: '#475569',
    yahooSymbol: 'CL=F',
    tvSymbol: 'NYMEX:CL1!',
    cnbcSymbol: '@CL.1',
  },
  {
    symbol: 'XAGUSD',
    name: 'Silver Spot / U.S. Dollar',
    exchange: 'COMEX',
    category: 'commodities',
    basePrice: 43.724,
    decimals: 3,
    volatility: 0.015,
    avgVolume: 82000,
    marketCap: 'Precious Metal',
    sector: 'Commodities',
    color: '#94A3B8',
    yahooSymbol: 'SI=F',
    tvSymbol: 'TVC:SILVER',
    cnbcSymbol: '@SI.1',
  },
];

export const SYMBOL_MAP: Record<string, SymbolInfo> = Object.fromEntries(
  SYMBOLS.map((s) => [s.symbol, s])
);

const BUILTIN_BY_TV: Record<string, SymbolInfo> = {};
for (const s of SYMBOLS) {
  if (s.tvSymbol) {
    const [, tvTicker] = s.tvSymbol.toUpperCase().split(':');
    const baseSym = s.symbol.replace(/\.(NS|BO)$/, '').toUpperCase();
    // Only alias when the built-in symbol itself represents the same ticker & exchange
    if (tvTicker === baseSym) {
      BUILTIN_BY_TV[s.tvSymbol.toUpperCase()] = s;
    }
  }
  if (s.binanceSymbol) {
    BUILTIN_BY_TV[`BINANCE:${s.binanceSymbol.toUpperCase()}`] = s;
  }
}

export function findBuiltinByTvSymbol(tvSymbol: string): SymbolInfo | undefined {
  return BUILTIN_BY_TV[tvSymbol.trim().toUpperCase()];
}

const CUSTOM_SYMBOLS_STORAGE_KEY = 'opentrade_custom_symbols_v1';
const CUSTOM_SYMBOLS: Record<string, SymbolInfo> = {};
let customSymbolsHydrated = false;

function hydrateCustomSymbolsOnce() {
  if (customSymbolsHydrated || typeof window === 'undefined') return;
  customSymbolsHydrated = true;
  try {
    const raw = window.localStorage.getItem(CUSTOM_SYMBOLS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, SymbolInfo>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object' && typeof v.symbol === 'string') {
          const upper = k.toUpperCase();
          CUSTOM_SYMBOLS[upper] = v;
          if (!SYMBOL_MAP[upper]) {
            SYMBOL_MAP[upper] = v;
          }
        }
      }
    }
  } catch {
    // ignore storage errors
  }
}

function persistCustomSymbols() {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(CUSTOM_SYMBOLS);
    const trimmed = entries.length > 300 ? entries.slice(-300) : entries;
    window.localStorage.setItem(
      CUSTOM_SYMBOLS_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(trimmed))
    );
  } catch {
    // ignore quota errors
  }
}

export function registerCustomSymbol(info: SymbolInfo) {
  hydrateCustomSymbolsOnce();
  const key = info.symbol.toUpperCase();
  const normalized: SymbolInfo = {
    ...info,
    symbol: key,
    displaySymbol:
      info.displaySymbol || (key.includes(':') ? key.slice(key.indexOf(':') + 1) : key),
  };
  CUSTOM_SYMBOLS[key] = normalized;
  SYMBOL_MAP[key] = normalized;
  persistCustomSymbols();
}

export function getDisplaySymbol(symbol: string): string {
  const info = getSymbolInfo(symbol);
  if (info.displaySymbol) return info.displaySymbol;
  const idx = symbol.indexOf(':');
  return idx >= 0 ? symbol.slice(idx + 1) : symbol;
}

function inferCnbcForRawTicker(rawTicker: string, exchangePrefix: string): string {
  const sym = rawTicker.toUpperCase();
  const ex = exchangePrefix.toUpperCase();
  if (sym === 'XAUUSD' || sym === 'GOLD' || sym.startsWith('GOLD')) return '@GC.1';
  if (sym === 'XAGUSD' || sym === 'SILVER' || sym.startsWith('SILVER')) return '@SI.1';
  if (sym === 'USOIL' || sym === 'WTI' || sym === 'CL1!') return '@CL.1';
  if (sym === 'UKOIL' || sym === 'BRENT') return '@LCO.1';
  if (sym === 'EURUSD') return 'EUR=';
  if (sym === 'GBPUSD') return 'GBP=';
  if (sym === 'USDJPY') return 'JPY=';
  if (sym === 'USDINR') return 'INR=';
  if (sym === 'AUDUSD') return 'AUD=';
  if (sym === 'USDCAD') return 'CAD=';
  if (sym === 'USDCHF') return 'CHF=';
  if (ex === 'NSE' || ex === 'BSE') {
    if (sym === 'NIFTY') return '.NSEI';
    if (sym === 'BANKNIFTY') return '.NSEBANK';
    if (sym === 'SENSEX') return '.BSESN';
    return `${sym}-IN`;
  }
  return sym;
}

export function getSymbolInfo(symbol: string): SymbolInfo {
  hydrateCustomSymbolsOnce();
  const key = symbol.toUpperCase();
  if (SYMBOL_MAP[key]) return SYMBOL_MAP[key];
  if (CUSTOM_SYMBOLS[key]) return CUSTOM_SYMBOLS[key];

  // Handle exchange-prefixed TradingView symbols like OANDA:XAUUSD, FX_IDC:XAUUSD, MCX:GOLD1!, VANTAGE:XAUUSD
  const colonIdx = key.indexOf(':');
  if (colonIdx > 0 && colonIdx < key.length - 1) {
    const prefix = key.slice(0, colonIdx);
    const rawTicker = key.slice(colonIdx + 1);
    const isGoldOrMetal =
      rawTicker === 'XAUUSD' ||
      rawTicker === 'XAGUSD' ||
      rawTicker.startsWith('GOLD') ||
      rawTicker.startsWith('SILVER');
    const isBinance = prefix === 'BINANCE' || prefix === 'BINANCEUS';
    const isIndia = prefix === 'NSE' || prefix === 'BSE' || prefix === 'MCX';
    const isFx =
      !isGoldOrMetal &&
      (prefix === 'FX' ||
        prefix === 'FX_IDC' ||
        prefix === 'OANDA' ||
        prefix === 'FOREXCOM') &&
      rawTicker.length === 6;

    const category: SymbolInfo['category'] = isGoldOrMetal
      ? rawTicker.includes('!') || prefix === 'MCX'
        ? 'futures'
        : 'commodities'
      : isBinance
      ? 'crypto'
      : isFx
      ? 'forex'
      : 'stocks';

    const decimals = isFx
      ? rawTicker.includes('JPY')
        ? 3
        : 5
      : rawTicker === 'XAGUSD'
      ? 3
      : 2;

    const synth: SymbolInfo = {
      symbol: key,
      displaySymbol: rawTicker,
      name: rawTicker,
      exchange: prefix,
      category,
      basePrice: 100,
      decimals,
      volatility: 0.015,
      avgVolume: 5000000,
      marketCap: '—',
      sector: `${prefix} · ${category.toUpperCase()}`,
      color: isGoldOrMetal ? '#EAB308' : isIndia ? '#FF9933' : '#2962FF',
      yahooSymbol:
        prefix === 'NSE' ? `${rawTicker}.NS` : prefix === 'BSE' ? `${rawTicker}.BO` : rawTicker,
      tvSymbol: key,
      cnbcSymbol: inferCnbcForRawTicker(rawTicker, prefix),
      binanceSymbol: isBinance && !rawTicker.includes('.P') ? rawTicker : undefined,
      nasdaqAssetClass: 'stocks',
    };
    CUSTOM_SYMBOLS[key] = synth;
    SYMBOL_MAP[key] = synth;
    return synth;
  }

  const isIndia = key.endsWith('.NS') || key.endsWith('.BO');
  const base = key.replace(/\.(NS|BO)$/, '');
  const synth: SymbolInfo = {
    symbol: key,
    displaySymbol: key,
    name: base,
    exchange: isIndia ? 'NSE' : 'NASDAQ',
    category: key.endsWith('USD') && key.length >= 6 && !key.includes('.') ? 'crypto' : 'stocks',
    basePrice: 100,
    decimals: 2,
    volatility: 0.015,
    avgVolume: 5000000,
    marketCap: '—',
    sector: 'Equity',
    color: isIndia ? '#FF9933' : '#2962FF',
    yahooSymbol: key,
    tvSymbol: isIndia ? `NSE:${base}` : `NASDAQ:${base}`,
    cnbcSymbol: isIndia ? `${base}-IN` : base,
    nasdaqAssetClass: 'stocks',
  };
  CUSTOM_SYMBOLS[key] = synth;
  SYMBOL_MAP[key] = synth;
  return synth;
}

export const DEFAULT_WATCHLIST_SYMBOLS: string[] = [
  'BTCUSD',
  'ETHUSD',
  'SOLUSD',
  'AAPL',
  'NVDA',
  'MSFT',
  'TSLA',
  'AMZN',
  'GOOGL',
  'META',
  'AMD',
  'PLTR',
  'JPM',
  'SPY',
  'QQQ',
  'NIFTY',
  'RELIANCE.NS',
  'TCS.NS',
  'HDFCBANK.NS',
  'SPX',
  'EURUSD',
  'XAUUSD',
];

export interface NewsItem {
  id: string;
  symbol: string;
  source: string;
  timeAgo: string;
  headline: string;
  sentiment: 'bullish' | 'bearish' | 'neutral';
}

export function getNewsForSymbol(symbol: string): NewsItem[] {
  const info = getSymbolInfo(symbol);
  return [
    {
      id: `${symbol}-n1`,
      symbol,
      source: 'Reuters',
      timeAgo: '14m ago',
      headline: `${info.name} (${symbol}) sees strong institutional order flow near key liquidity zone`,
      sentiment: 'bullish',
    },
    {
      id: `${symbol}-n2`,
      symbol,
      source: 'Bloomberg',
      timeAgo: '1h ago',
      headline: `Options implied volatility on ${symbol} tightens ahead of macro data release`,
      sentiment: 'neutral',
    },
    {
      id: `${symbol}-n3`,
      symbol,
      source: 'MarketWatch',
      timeAgo: '3h ago',
      headline: `Technical outlook: ${symbol} tests upper channel resistance as momentum builds`,
      sentiment: 'bullish',
    },
    {
      id: `${symbol}-n4`,
      symbol,
      source: 'CNBC',
      timeAgo: '5h ago',
      headline: `Analysts revise targets across ${info.sector} sector amid shifting yields`,
      sentiment: 'neutral',
    },
    {
      id: `${symbol}-n5`,
      symbol,
      source: 'TradingEconomics',
      timeAgo: '8h ago',
      headline: `Volume surges 18% above 20-day average as ${symbol} breaks intraday pivot`,
      sentiment: 'bullish',
    },
  ];
}

export function formatPrice(price: number, decimals = 2): string {
  if (!Number.isFinite(price)) return '—';
  return price.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatVolume(vol: number): string {
  if (!Number.isFinite(vol)) return '—';
  if (vol >= 1e12) return `${(vol / 1e12).toFixed(2)}T`;
  if (vol >= 1e9) return `${(vol / 1e9).toFixed(2)}B`;
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(2)}M`;
  if (vol >= 1e3) return `${(vol / 1e3).toFixed(2)}K`;
  return vol.toFixed(0);
}
