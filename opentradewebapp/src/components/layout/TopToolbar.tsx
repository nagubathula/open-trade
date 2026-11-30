'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { usePwa } from '@/lib/pwa';
import { INDICATOR_TEMPLATES, useTrading } from '@/lib/store';
import {
  buildTimeframe,
  getAllTimeframeEntries,
  getTimeframeLabel,
  TimeframeUnit,
} from '@/lib/timeframes';
import { getLayoutDefinition } from '@/lib/layouts';
import { getDisplaySymbol } from '@/lib/symbols';
import { LayoutPickerPopover, LayoutWireframeIcon } from './LayoutPickerPopover';
import { OiProfileToolbarControl } from './OiProfileToolbarControl';
import { ChartStylePicker } from './ChartStylePicker';
import {
  Activity,
  AlarmClock,
  AlertTriangle,
  Camera,
  ChevronDown,
  Cloud,
  CloudOff,
  Database,
  Download,
  FastForward,
  Keyboard,
  LayoutTemplate,
  Loader2,
  LogIn,
  LogOut,
  Maximize2,
  Menu,
  Moon,
  Plus,
  PlusCircle,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Share2,
  Star,
  Sun,
  Trash2,
  Undo2,
  User,
  X,
} from 'lucide-react';

const CUSTOM_UNIT_OPTIONS: { value: TimeframeUnit; label: string }[] = [
  { value: 's', label: 'Seconds' },
  { value: 'm', label: 'Minutes' },
  { value: 'h', label: 'Hours' },
  { value: 'D', label: 'Days' },
  { value: 'W', label: 'Weeks' },
  { value: 'M', label: 'Months' },
];

export function TopToolbar() {
  const {
    theme,
    toggleTheme,
    symbol,
    timeframe,
    setTimeframe,
    favoriteTimeframes,
    toggleFavoriteTimeframe,
    customTimeframes,
    addCustomTimeframe,
    removeCustomTimeframe,
    layoutMode,
    indicators,
    applyIndicatorTemplate,
    setActiveTool,
    canUndo,
    canRedo,
    undoDrawing,
    redoDrawing,
    replayActive,
    startReplay,
    stopReplay,
    rightPanelOpen,
    setRightPanelOpen,
    rightPanelTab,
    setRightPanelTab,
    setSymbolModalOpen,
    quickSearchModalOpen,
    setQuickSearchModalOpen,
    setCompareModalOpen,
    setIndicatorsModalOpen,
    openAlertModalAtPrice,
    setSettingsModalOpen,
    setGoToDateModalOpen,
    setShortcutsModalOpen,
    requestRange,
    savedLayouts,
    activeLayoutName,
    saveCurrentLayout,
    loadSavedLayout,
    deleteSavedLayout,
    triggerSnapshot,
    exportChartCsv,
    resetWorkspace,
    pushToast,
    cloudSyncStatus,
    syncNow,
  } = useTrading();

  const {
    user,
    profile,
    loading: authLoading,
    openAuthModal,
    setAccountModalOpen,
    signOut,
  } = useAuth();

  const { canInstall, triggerInstall } = usePwa();

  const displayName =
    profile?.full_name ||
    (user?.user_metadata?.full_name as string) ||
    user?.email?.split('@')[0] ||
    'OpenTrade';

  const userInitials = useMemo(() => {
    if (!user) return 'OT';
    const parts = displayName.split(/\s+/).filter(Boolean);
    return (
      parts
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('') || 'OT'
    );
  }, [user, displayName]);

  const [openMenu, setOpenMenu] = useState<
    null | 'main' | 'tf' | 'chartType' | 'templates' | 'layout' | 'savedLayouts' | 'account'
  >(null);
  const [newLayoutName, setNewLayoutName] = useState('');
  const [customTfValue, setCustomTfValue] = useState('7');
  const [customTfUnit, setCustomTfUnit] = useState<TimeframeUnit>('m');
  const barRef = useRef<HTMLDivElement | null>(null);

  const groupedTimeframes = useMemo(() => {
    const entries = getAllTimeframeEntries(customTimeframes);
    const groups: { name: string; items: typeof entries }[] = [];
    for (const entry of entries) {
      let grp = groups.find((g) => g.name === entry.group);
      if (!grp) {
        grp = { name: entry.group, items: [] };
        groups.push(grp);
      }
      grp.items.push(entry);
    }
    return groups;
  }, [customTimeframes]);

  const parsedCustomPreview = useMemo(() => {
    const n = parseInt(customTfValue, 10);
    if (!Number.isFinite(n) || n < 1) return null;
    return buildTimeframe(n, customTfUnit);
  }, [customTfValue, customTfUnit]);

  const activeTfInFavorites = favoriteTimeframes.includes(timeframe);

  useEffect(() => {
    const onDocPointerDown = (e: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('pointerdown', onDocPointerDown);
    return () => document.removeEventListener('pointerdown', onDocPointerDown);
  }, []);

  // Global TradingView Keyboard Shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inInput =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSymbolModalOpen(false);
        setQuickSearchModalOpen(!quickSearchModalOpen);
        return;
      }
      if (inInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoDrawing();
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsModalOpen(true);
      } else if (e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 't') {
          e.preventDefault();
          setActiveTool('trendline');
        } else if (k === 'h') {
          e.preventDefault();
          setActiveTool('horizontal_line');
        } else if (k === 'v') {
          e.preventDefault();
          setActiveTool('vertical_line');
        } else if (k === 'f') {
          e.preventDefault();
          setActiveTool('fib_retracement');
        } else if (k === 'a') {
          e.preventDefault();
          openAlertModalAtPrice();
        } else if (k === 'g') {
          e.preventDefault();
          setGoToDateModalOpen(true);
        } else if (k === 'r') {
          e.preventDefault();
          requestRange('All');
        } else if (k === 's') {
          e.preventDefault();
          triggerSnapshot();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    setSymbolModalOpen,
    quickSearchModalOpen,
    setQuickSearchModalOpen,
    undoDrawing,
    setShortcutsModalOpen,
    setActiveTool,
    openAlertModalAtPrice,
    setGoToDateModalOpen,
    requestRange,
    triggerSnapshot,
  ]);

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <header
      ref={barRef}
      className="relative z-30 flex h-[38px] w-full shrink-0 items-center justify-between border-b border-tv-border bg-tv-surface px-1 text-[13px] text-tv-text"
    >
      {/* Left Cluster */}
      <div className="flex items-center gap-0.5 overflow-visible">
        {/* Main Menu / Profile Button */}
        <div className="relative">
          <button
            title="OpenTrade Menu"
            onClick={() => setOpenMenu(openMenu === 'main' ? null : 'main')}
            className="flex h-[30px] w-[32px] items-center justify-center rounded text-tv-text transition-colors hover:bg-tv-hover"
          >
            <Menu className="h-4 w-4" />
          </button>

          {openMenu === 'main' && (
            <div className="tv-popover absolute left-0 top-[36px] z-50 w-60 rounded-md py-1.5 text-xs">
              <div className="flex items-center gap-2 border-b border-tv-border px-3 pb-2 pt-1">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-tv-blue text-xs font-bold text-white">
                  {userInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-semibold text-tv-text">
                    <span className="truncate">{user ? displayName : 'OpenTrade'}</span>
                    <span className="shrink-0 rounded bg-tv-blue px-1 py-0.5 text-[9px] font-bold text-white">
                      {user ? 'SYNCED' : 'PRO FREE'}
                    </span>
                  </div>
                  <div className="truncate text-[10px] text-tv-muted">
                    {user ? user.email : 'Sign in required'}
                  </div>
                </div>
              </div>
              {user ? (
                <button
                  onClick={() => {
                    setAccountModalOpen(true);
                    setOpenMenu(null);
                  }}
                  className="mt-1 flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
                >
                  <User className="h-3.5 w-3.5 text-tv-blue" />
                  Account & Cloud Database
                </button>
              ) : (
                <button
                  onClick={() => {
                    openAuthModal('signin');
                    setOpenMenu(null);
                  }}
                  className="mt-1 flex w-full items-center gap-2 px-3 py-1.5 font-medium text-tv-blue hover:bg-tv-hover"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In / Create Account
                </button>
              )}
              {canInstall && (
                <button
                  onClick={async () => {
                    setOpenMenu(null);
                    const res = await triggerInstall();
                    if (res === 'accepted') {
                      pushToast('App Installed', 'OpenTrade has been added to your device', 'success');
                    }
                  }}
                  className="mt-1 flex w-full items-center justify-between px-3 py-1.5 font-medium text-tv-blue hover:bg-tv-hover"
                >
                  <span className="flex items-center gap-2">
                    <Download className="h-3.5 w-3.5" />
                    Install OpenTrade App
                  </span>
                  <span className="rounded bg-tv-blue/15 px-1.5 py-0.5 text-[9px] font-bold">
                    PWA
                  </span>
                </button>
              )}
              <button
                onClick={() => {
                  toggleTheme();
                  setOpenMenu(null);
                }}
                className="mt-1 flex w-full items-center justify-between px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <span className="flex items-center gap-2">
                  {theme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-tv-blue" />
                  )}
                  {theme === 'dark' ? 'Light Color Theme' : 'Dark Color Theme'}
                </span>
              </button>
              <button
                onClick={() => {
                  setSettingsModalOpen(true);
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <Settings className="h-3.5 w-3.5 text-tv-muted" />
                Chart Settings
              </button>
              <button
                onClick={() => {
                  triggerSnapshot();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <Camera className="h-3.5 w-3.5 text-tv-muted" />
                Download Chart Snapshot
              </button>
              <button
                onClick={() => {
                  exportChartCsv();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <Download className="h-3.5 w-3.5 text-tv-blue" />
                Export Chart Data (CSV)
              </button>
              <button
                onClick={() => {
                  setShortcutsModalOpen(true);
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
              >
                <Keyboard className="h-3.5 w-3.5 text-tv-muted" />
                Keyboard Shortcuts (?)
              </button>
              <div className="my-1 h-px bg-tv-border" />
              <button
                onClick={() => {
                  resetWorkspace();
                  setOpenMenu(null);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-red hover:bg-tv-hover"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Workspace
              </button>
            </div>
          )}
        </div>

        {/* Symbol Search Button */}
        <button
          onClick={() => setSymbolModalOpen(true)}
          title={`Symbol Search: ${symbol} (Type anywhere)`}
          className="flex h-[30px] items-center gap-1.5 rounded px-2 font-bold tracking-tight text-tv-text transition-colors hover:bg-tv-hover"
        >
          <Search className="h-3.5 w-3.5 text-tv-muted" />
          <span>{getDisplaySymbol(symbol)}</span>
        </button>

        {/* Compare / Add Symbol */}
        <button
          onClick={() => setCompareModalOpen(true)}
          title="Compare or Add Symbol"
          className="flex h-[30px] w-[28px] items-center justify-center rounded text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
        >
          <PlusCircle className="h-4 w-4" />
        </button>

        <div className="mx-1 h-5 w-px bg-tv-border" />

        {/* Timeframe Quick Selector */}
        <div className="relative flex items-center">
          <div className="hidden items-center lg:flex">
            {favoriteTimeframes.map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                title={getTimeframeLabel(tf)}
                className={`h-[30px] rounded px-1.5 text-[12.5px] font-medium transition-colors ${
                  timeframe === tf
                    ? 'text-tv-blue bg-tv-blue/10 font-semibold'
                    : 'text-tv-text hover:bg-tv-hover'
                }`}
              >
                {tf}
              </button>
            ))}
            {!activeTfInFavorites && (
              <button
                onClick={() => setOpenMenu(openMenu === 'tf' ? null : 'tf')}
                title={`Active interval: ${getTimeframeLabel(timeframe)}`}
                className="h-[30px] rounded bg-tv-blue/10 px-1.5 text-[12.5px] font-semibold text-tv-blue transition-colors hover:bg-tv-blue/15"
              >
                {timeframe}
              </button>
            )}
          </div>

          <button
            onClick={() => setOpenMenu(openMenu === 'tf' ? null : 'tf')}
            title="All Time Intervals"
            className="flex h-[30px] items-center gap-0.5 rounded px-1.5 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <span className="font-semibold text-tv-blue lg:hidden">{timeframe}</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {openMenu === 'tf' && (
            <div className="tv-popover absolute left-0 top-[36px] z-50 w-60 overflow-hidden rounded-md text-xs shadow-2xl">
              <div className="max-h-[340px] overflow-y-auto py-1">
                {groupedTimeframes.map((grp, gIdx) => (
                  <div key={grp.name} className={gIdx > 0 ? 'mt-1 border-t border-tv-border pt-1' : ''}>
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                      {grp.name}
                    </div>
                    {grp.items.map((item) => {
                      const isActive = timeframe === item.value;
                      const isFav = favoriteTimeframes.includes(item.value);
                      return (
                        <div
                          key={item.value}
                          onClick={() => {
                            setTimeframe(item.value);
                            setOpenMenu(null);
                          }}
                          className={`group flex w-full cursor-pointer items-center justify-between px-3 py-1.5 transition-colors hover:bg-tv-hover ${
                            isActive ? 'bg-tv-blue/10 text-tv-blue font-semibold' : 'text-tv-text'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate">{item.label}</span>
                            {item.isCustom && (
                              <span className="rounded bg-tv-surface2 px-1 py-0.2 text-[9px] font-medium text-tv-muted">
                                Custom
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <span className="text-[11px] text-tv-muted">{item.value}</span>
                            {item.isCustom && (
                              <button
                                type="button"
                                title={`Remove ${item.label}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeCustomTimeframe(item.value);
                                }}
                                className="touch-reveal rounded p-0.5 text-tv-muted opacity-0 transition-opacity hover:text-tv-red group-hover:opacity-100"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavoriteTimeframe(item.value);
                              }}
                              className={`rounded p-0.5 transition-colors ${
                                isFav
                                  ? 'text-amber-400 hover:text-amber-300'
                                  : 'text-tv-muted opacity-40 hover:text-amber-400 group-hover:opacity-100'
                              }`}
                            >
                              <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Add Custom Interval (TradingView-style e.g. 7m, 3m, 45m, 2h) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!parsedCustomPreview) return;
                  addCustomTimeframe(parsedCustomPreview.value, false);
                  setOpenMenu(null);
                }}
                className="border-t border-tv-border bg-tv-surface2/40 p-2"
              >
                <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                  Add Custom Interval
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={customTfValue}
                    onChange={(e) => setCustomTfValue(e.target.value)}
                    placeholder="7"
                    className="w-14 rounded border border-tv-border bg-tv-bg px-1.5 py-1 text-center text-xs font-medium text-tv-text tabular-nums outline-none focus:border-tv-blue"
                  />
                  <select
                    value={customTfUnit}
                    onChange={(e) => setCustomTfUnit(e.target.value as TimeframeUnit)}
                    className="flex-1 rounded border border-tv-border bg-tv-bg px-1.5 py-1 text-xs text-tv-text outline-none focus:border-tv-blue"
                  >
                    {CUSTOM_UNIT_OPTIONS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!parsedCustomPreview}
                    title={
                      parsedCustomPreview
                        ? `Add & switch to ${parsedCustomPreview.label}`
                        : 'Enter a valid interval'
                    }
                    className="flex items-center gap-0.5 rounded bg-tv-blue px-2 py-1 text-xs font-semibold text-white transition-colors hover:bg-tv-blueHover disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3" />
                    Add
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        <div className="mx-1 h-5 w-px bg-tv-border" />

        {/* TradingView Chart Styles + Pinned Favorites Bar */}
        <ChartStylePicker
          isOpen={openMenu === 'chartType'}
          onToggle={() => setOpenMenu(openMenu === 'chartType' ? null : 'chartType')}
          onClose={() => setOpenMenu(null)}
        />

        <div className="mx-1 h-5 w-px bg-tv-border" />

        {/* Indicators Button */}
        <button
          onClick={() => setIndicatorsModalOpen(true)}
          title="Indicators, Metrics & Strategies"
          className="flex h-[30px] items-center gap-1.5 rounded px-2 text-tv-text transition-colors hover:bg-tv-hover"
        >
          <Activity className="h-4 w-4 text-tv-muted" />
          <span className="hidden md:inline font-medium">Indicators</span>
          {indicators.length > 0 && (
            <span className="rounded bg-tv-hover px-1 text-[10px] font-semibold text-tv-muted">
              {indicators.length}
            </span>
          )}
        </button>

        {/* Indicator Templates Dropdown */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'templates' ? null : 'templates')}
            title="Indicator Templates"
            className="flex h-[30px] items-center gap-0.5 rounded px-1.5 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <LayoutTemplate className="h-3.5 w-3.5" />
            <ChevronDown className="h-3 w-3" />
          </button>

          {openMenu === 'templates' && (
            <div className="tv-popover absolute left-0 top-[36px] z-50 w-64 rounded-md py-1 text-xs">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Indicator Templates
              </div>
              {INDICATOR_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => {
                    applyIndicatorTemplate(tpl.id);
                    setOpenMenu(null);
                  }}
                  className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-tv-hover"
                >
                  <span className="font-semibold text-tv-text">{tpl.name}</span>
                  <span className="text-[10.5px] text-tv-muted">{tpl.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Alert Button */}
        <button
          onClick={() => openAlertModalAtPrice()}
          title="Create Alert (Alt+A)"
          className="flex h-[30px] items-center gap-1.5 rounded px-2 text-tv-text transition-colors hover:bg-tv-hover"
        >
          <AlarmClock className="h-4 w-4 text-tv-muted" />
          <span className="hidden lg:inline font-medium">Alert</span>
        </button>

        {/* Bar Replay Button */}
        <button
          onClick={() => (replayActive ? stopReplay() : startReplay())}
          title="Bar Replay"
          className={`flex h-[30px] items-center gap-1.5 rounded px-2 transition-colors ${
            replayActive
              ? 'bg-tv-blue/15 text-tv-blue font-semibold'
              : 'text-tv-text hover:bg-tv-hover'
          }`}
        >
          <FastForward className="h-4 w-4" />
          <span className="hidden lg:inline font-medium">Replay</span>
        </button>

        {/* Options Chain Button */}
        <button
          onClick={() => {
            if (rightPanelOpen && rightPanelTab === 'options') {
              setRightPanelOpen(false);
            } else {
              setRightPanelTab('options');
              setRightPanelOpen(true);
            }
          }}
          title="Symbolwise Options Chain (Alt+O)"
          className={`flex h-[30px] items-center gap-1.5 rounded px-2 transition-colors ${
            rightPanelOpen && rightPanelTab === 'options'
              ? 'bg-tv-blue/15 text-tv-blue font-semibold'
              : 'text-tv-text hover:bg-tv-hover'
          }`}
        >
          <svg
            viewBox="0 0 18 18"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M9 2.5v13M2.5 6h4.5M2.5 12h4.5M11 6h4.5M11 12h4.5" strokeLinecap="round" />
            <circle cx="9" cy="9" r="1.5" fill="currentColor" stroke="none" />
          </svg>
          <span className="hidden xl:inline font-medium">Options</span>
        </button>

        {/* Upstox-style On-Chart OI Profile Toggle & Settings Dropdown */}
        <OiProfileToolbarControl />

        <div className="mx-1 hidden h-5 w-px bg-tv-border sm:block" />

        {/* Undo / Redo */}
        <div className="hidden items-center sm:flex">
          <button
            onClick={undoDrawing}
            disabled={!canUndo}
            title="Undo Drawing (⌘Z)"
            className="flex h-[30px] w-[28px] items-center justify-center rounded text-tv-text transition-colors hover:bg-tv-hover disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={redoDrawing}
            disabled={!canRedo}
            title="Redo Drawing"
            className="flex h-[30px] w-[28px] items-center justify-center rounded text-tv-text transition-colors hover:bg-tv-hover disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Right Cluster */}
      <div className="flex items-center gap-1">
        {/* Multi-Chart Layout & Sync in Layout Popover (1 through 16 Charts) */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'layout' ? null : 'layout')}
            title="Select Layout & Sync Options"
            className={`flex h-[30px] items-center gap-1 rounded px-1.5 transition-colors ${
              openMenu === 'layout'
                ? 'bg-tv-hover text-tv-blue'
                : 'text-tv-text hover:bg-tv-hover'
            }`}
          >
            <LayoutWireframeIcon layout={getLayoutDefinition(layoutMode)} size={18} />
            <ChevronDown className="h-3 w-3 text-tv-muted" />
          </button>

          {openMenu === 'layout' && (
            <LayoutPickerPopover onClose={() => setOpenMenu(null)} />
          )}
        </div>

        {/* Saved Layouts Manager Dropdown */}
        <div className="relative hidden xl:block">
          <button
            onClick={() => setOpenMenu(openMenu === 'savedLayouts' ? null : 'savedLayouts')}
            className="flex h-[30px] items-center gap-1.5 rounded px-2 text-xs text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-tv-green" />
            <span className="max-w-[110px] truncate">{activeLayoutName}</span>
            <ChevronDown className="h-3 w-3" />
          </button>

          {openMenu === 'savedLayouts' && (
            <div className="tv-popover absolute right-0 top-[36px] z-50 w-64 rounded-md p-2 text-xs">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Save Current Workspace
              </div>
              <div className="flex gap-1.5">
                <input
                  value={newLayoutName}
                  onChange={(e) => setNewLayoutName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newLayoutName.trim()) {
                      saveCurrentLayout(newLayoutName);
                      setNewLayoutName('');
                    }
                  }}
                  placeholder="Layout name..."
                  className="flex-1 rounded border border-tv-border bg-tv-bg px-2 py-1 text-xs text-tv-text outline-none focus:border-tv-blue"
                />
                <button
                  onClick={() => {
                    saveCurrentLayout(newLayoutName || `${symbol} Setup`);
                    setNewLayoutName('');
                  }}
                  className="flex items-center gap-1 rounded bg-tv-blue px-2 py-1 font-semibold text-white hover:bg-tv-blueHover"
                >
                  <Save className="h-3 w-3" />
                  Save
                </button>
              </div>

              {savedLayouts.length > 0 && (
                <div className="mt-2.5 border-t border-tv-border pt-2">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                    Saved Layouts ({savedLayouts.length})
                  </div>
                  <div className="max-h-40 space-y-0.5 overflow-y-auto">
                    {savedLayouts.map((lay) => (
                      <div
                        key={lay.id}
                        onClick={() => {
                          loadSavedLayout(lay.id);
                          setOpenMenu(null);
                        }}
                        className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 hover:bg-tv-hover"
                      >
                        <span className="truncate font-medium text-tv-text">{lay.name}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSavedLayout(lay.id);
                          }}
                          className="p-0.5 text-tv-muted hover:text-tv-red"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mx-0.5 h-5 w-px bg-tv-border" />

        {/* Quick Search — Search tool or function (⌘K) (Exact TradingView Icon) */}
        <button
          onClick={() => setQuickSearchModalOpen(true)}
          title="Quick search (⌘K)"
          className={`flex h-[30px] w-[30px] items-center justify-center rounded transition-colors ${
            quickSearchModalOpen
              ? 'bg-tv-hover text-tv-text'
              : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
          }`}
        >
          <svg
            viewBox="0 0 20 20"
            className="h-[17px] w-[17px]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
          >
            <circle cx="8.8" cy="8.8" r="5.6" />
            <path d="M13 13l4 4" strokeLinecap="round" />
            <path
              d="M9.4 5.6L6.9 9.2h2.2l-.5 2.8 2.6-3.6H9l.4-2.8z"
              fill="currentColor"
              stroke="none"
            />
          </svg>
        </button>

        {/* Install PWA Quick Button (shown when installable & not yet installed) */}
        {canInstall && (
          <button
            onClick={async () => {
              const res = await triggerInstall();
              if (res === 'accepted') {
                pushToast('App Installed', 'OpenTrade has been added to your device', 'success');
              }
            }}
            title="Install OpenTrade App"
            className="flex h-[30px] items-center gap-1 rounded border border-tv-blue/35 bg-tv-blue/10 px-2 text-xs font-semibold text-tv-blue transition-colors hover:bg-tv-blue/20"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Install</span>
          </button>
        )}

        {/* Theme Quick Switch */}
        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="flex h-[30px] w-[30px] items-center justify-center rounded text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Settings */}
        <button
          onClick={() => setSettingsModalOpen(true)}
          title="Chart Settings"
          className="flex h-[30px] w-[30px] items-center justify-center rounded text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
        >
          <Settings className="h-4 w-4" />
        </button>

        {/* Fullscreen */}
        <button
          onClick={handleFullscreen}
          title="Fullscreen Mode"
          className="hidden h-[30px] w-[30px] items-center justify-center rounded text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text sm:flex"
        >
          <Maximize2 className="h-4 w-4" />
        </button>

        {/* Camera Snapshot */}
        <button
          onClick={triggerSnapshot}
          title="Take a Snapshot (PNG)"
          className="flex h-[30px] w-[30px] items-center justify-center rounded text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
        >
          <Camera className="h-4 w-4" />
        </button>

        {/* Publish Button (Signature TradingView Blue Pill) */}
        <button
          onClick={() => {
            navigator.clipboard?.writeText(window.location.href).catch(() => {});
            pushToast('Idea Shared', `Copied ${symbol} ${timeframe} chart link`, 'success');
          }}
          className="ml-1 flex h-[28px] items-center gap-1.5 rounded bg-tv-blue px-2.5 text-xs font-semibold text-white transition-colors hover:bg-tv-blueHover"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Publish</span>
        </button>

        {/* User Auth & Cloud Sync Menu */}
        <div className="relative ml-0.5">
          {authLoading ? (
            <div className="flex h-[28px] w-[28px] items-center justify-center rounded text-tv-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            </div>
          ) : user ? (
            <>
              <button
                onClick={() => setOpenMenu(openMenu === 'account' ? null : 'account')}
                title={`${displayName} (${
                  cloudSyncStatus === 'synced'
                    ? 'Cloud Synced'
                    : cloudSyncStatus === 'syncing' || cloudSyncStatus === 'loading'
                    ? 'Syncing...'
                    : cloudSyncStatus === 'schema_missing'
                    ? 'Database Setup Needed'
                    : 'Sync Issue'
                })`}
                className="flex h-[28px] items-center gap-1.5 rounded border border-tv-border bg-tv-surface2/60 pl-1 pr-2 text-xs font-medium text-tv-text transition-colors hover:bg-tv-hover"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-tv-blue text-[10px] font-bold text-white">
                  {userInitials}
                </span>
                {cloudSyncStatus === 'syncing' || cloudSyncStatus === 'loading' ? (
                  <Loader2 className="h-3 w-3 animate-spin text-tv-blue" />
                ) : cloudSyncStatus === 'synced' ? (
                  <Cloud className="h-3 w-3 text-tv-green" />
                ) : cloudSyncStatus === 'schema_missing' ? (
                  <AlertTriangle className="h-3 w-3 text-amber-400" />
                ) : (
                  <CloudOff className="h-3 w-3 text-tv-red" />
                )}
              </button>

              {openMenu === 'account' && (
                <div className="tv-popover absolute right-0 top-[36px] z-50 w-60 rounded-md py-1.5 text-xs">
                  <div className="border-b border-tv-border px-3 pb-2 pt-1">
                    <div className="truncate font-semibold text-tv-text">{displayName}</div>
                    <div className="truncate text-[10.5px] text-tv-muted">{user.email}</div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px]">
                      {cloudSyncStatus === 'synced' && (
                        <span className="inline-flex items-center gap-1 text-tv-green">
                          <Cloud className="h-3 w-3" /> Cloud synced
                        </span>
                      )}
                      {(cloudSyncStatus === 'syncing' || cloudSyncStatus === 'loading') && (
                        <span className="inline-flex items-center gap-1 text-tv-blue">
                          <Loader2 className="h-3 w-3 animate-spin" /> Syncing workspace...
                        </span>
                      )}
                      {cloudSyncStatus === 'schema_missing' && (
                        <span className="inline-flex items-center gap-1 text-amber-400">
                          <AlertTriangle className="h-3 w-3" /> Run schema.sql in Supabase
                        </span>
                      )}
                      {cloudSyncStatus === 'error' && (
                        <span className="inline-flex items-center gap-1 text-tv-red">
                          <CloudOff className="h-3 w-3" /> Sync error
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setAccountModalOpen(true);
                      setOpenMenu(null);
                    }}
                    className="mt-1 flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
                  >
                    <Database className="h-3.5 w-3.5 text-tv-blue" />
                    Profile & Cloud Sync
                  </button>
                  <button
                    onClick={() => {
                      syncNow();
                      setOpenMenu(null);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-text hover:bg-tv-hover"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-tv-muted" />
                    Sync Now
                  </button>
                  <div className="my-1 h-px bg-tv-border" />
                  <button
                    onClick={async () => {
                      setOpenMenu(null);
                      await signOut();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-tv-red hover:bg-tv-hover"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              onClick={() => openAuthModal('signin')}
              title="Sign in to sync your workspace across devices"
              className="flex h-[28px] items-center gap-1.5 rounded border border-tv-border bg-tv-surface2/60 px-2.5 text-xs font-semibold text-tv-text transition-colors hover:border-tv-blue/60 hover:bg-tv-hover"
            >
              <LogIn className="h-3.5 w-3.5 text-tv-blue" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
