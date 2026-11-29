import {
  ChartPaneConfig,
  ChartSettings,
  ChartType,
  ClosedTrade,
  DrawingObject,
  DrawingToolType,
  IndicatorConfig,
  IndicatorType,
  JournalNote,
  LayoutMode,
  OiProfileSettings,
  Order,
  Position,
  PriceAlert,
  SavedLayout,
  SavedPineScript,
  ThemeMode,
  Timeframe,
} from './trading';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  username: string | null;
  avatar_url: string;
  plan: string;
  created_at?: string;
  updated_at?: string;
}

export interface SyncPrefsPayload {
  syncSymbol: boolean;
  syncInterval: boolean;
  syncCrosshair: boolean;
  syncTime: boolean;
  syncDateRange: boolean;
  syncDrawings: boolean;
  syncIndicators: boolean;
  syncChartType: boolean;
}

export interface WorkspaceCloudPayload {
  theme: ThemeMode;
  timezone: string;
  layoutMode: LayoutMode;
  activeLayoutName: string;
  panes: ChartPaneConfig[];
  watchlist: string[];
  watchlistFlags: Record<string, string>;
  indicators: IndicatorConfig[];
  settings: ChartSettings;
  syncPrefs: SyncPrefsPayload;
  oiProfile: OiProfileSettings;
  favoriteTimeframes: Timeframe[];
  customTimeframes: Timeframe[];
  favoriteTimezones: string[];
  favoriteTools: DrawingToolType[];
  favoriteChartTypes: ChartType[];
  favoriteIndicators: IndicatorType[];
  finnhubApiKey: string;
  savedLayouts: SavedLayout[];
  drawings: DrawingObject[];
  alerts: PriceAlert[];
  savedScripts: SavedPineScript[];
  journalNotes: JournalNote[];
  cashBalance: number;
  positions: Position[];
  orders: Order[];
  closedTrades: ClosedTrade[];
}

export type CloudSyncStatus =
  | 'guest'
  | 'loading'
  | 'syncing'
  | 'synced'
  | 'error'
  | 'schema_missing';

export interface WorkspaceGetResponse {
  ok: boolean;
  schemaReady: boolean;
  hasCloudData: boolean;
  workspace?: Partial<WorkspaceCloudPayload>;
  updatedAt?: string | null;
  error?: string;
}

export interface WorkspacePutResponse {
  ok: boolean;
  schemaReady: boolean;
  syncedAt?: number;
  error?: string;
}
