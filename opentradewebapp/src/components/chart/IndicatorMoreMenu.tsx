'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IndicatorConfig, IndicatorScalePin, Timeframe } from '@/types/trading';
import { useTrading } from '@/lib/store';
import { getTimeframeSeconds } from '@/lib/timeframes';
import {
  AlarmClockPlus,
  ArrowUpDown,
  Check,
  ChevronRight,
  Code2,
  Copy,
  Delete,
  Eye,
  EyeOff,
  Layers,
  LineChart,
  MoreHorizontal,
  MoveVertical,
  Settings,
  Star,
  Trash2,
} from 'lucide-react';

interface IndicatorLegendActionsProps {
  indicator: IndicatorConfig;
  paneId: string;
  timeframe: Timeframe;
  latestValue?: number | null;
  onSelectPane: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  alwaysVisible?: boolean;
}

type SubMenuKey =
  | null
  | 'add_on'
  | 'visual_order'
  | 'visibility'
  | 'move_to'
  | 'pin_scale';

const MENU_WIDTH = 276;
const MENU_EST_HEIGHT = 485;

export function IndicatorLegendActions({
  indicator,
  paneId,
  timeframe,
  latestValue,
  onSelectPane,
  canMoveUp = false,
  canMoveDown = false,
  alwaysVisible = false,
}: IndicatorLegendActionsProps) {
  const {
    toggleIndicatorVisibility,
    setEditingIndicatorId,
    removeIndicator,
    openIndicatorSourceCode,
    openAlertModalAtPrice,
    setIndicatorsModalOpen,
    addIndicatorToEntireLayout,
    favoriteIndicators,
    toggleFavoriteIndicator,
    reorderIndicator,
    moveIndicatorPane,
    updateIndicator,
    setAboutIndicator,
    duplicateIndicator,
    openObjectTree,
    pushToast,
  } = useTrading();

  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; subLeft: boolean }>({
    top: 100,
    left: 100,
    subLeft: false,
  });
  const [activeSub, setActiveSub] = useState<SubMenuKey>(null);

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const isFavorite = favoriteIndicators.includes(indicator.type);
  const currentScale: IndicatorScalePin = indicator.scale ?? 'right';
  const currentVisMode = indicator.visibilityRule?.mode ?? 'all';
  const shortName = indicator.name.split(' ')[0] || indicator.name;

  const openMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectPane();
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect ? rect.left : e.clientX;
    let top = rect ? rect.bottom + 4 : e.clientY + 4;

    if (left + MENU_WIDTH > vw - 10) left = Math.max(8, vw - MENU_WIDTH - 10);
    if (top + MENU_EST_HEIGHT > vh - 10) {
      top = Math.max(8, (rect ? rect.top : e.clientY) - MENU_EST_HEIGHT);
    }
    const subLeft = left + MENU_WIDTH + 215 > vw - 8;
    setMenuPos({ top, left, subLeft });
    setActiveSub(null);
    setMenuOpen(true);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const closeAnd = (fn: () => void) => {
    setMenuOpen(false);
    setActiveSub(null);
    fn();
  };

  const setVisRule = (
    mode: 'all' | 'current_and_below' | 'current_and_above' | 'current_only'
  ) => {
    closeAnd(() => {
      const refSeconds = getTimeframeSeconds(timeframe);
      updateIndicator(
        indicator.id,
        {
          visibilityRule:
            mode === 'all'
              ? { mode: 'all' }
              : { mode, refSeconds, refLabel: timeframe },
        },
        paneId
      );
      const msg =
        mode === 'all'
          ? `${indicator.name} visible on all intervals`
          : mode === 'current_only'
          ? `${indicator.name} visible only on ${timeframe}`
          : mode === 'current_and_below'
          ? `${indicator.name} visible on ${timeframe} and lower intervals`
          : `${indicator.name} visible on ${timeframe} and higher intervals`;
      pushToast('Interval Visibility', msg, 'info');
    });
  };

  const setScalePin = (scale: IndicatorScalePin) => {
    closeAnd(() => {
      updateIndicator(indicator.id, { scale }, paneId);
      pushToast(
        'Scale Pinned',
        scale === 'left'
          ? `${indicator.name} pinned to left price scale`
          : scale === 'none'
          ? `${indicator.name} unpinned (no scale)`
          : `${indicator.name} pinned to right price scale`,
        'info'
      );
    });
  };

  const toggleSubMaOverlay = (period: number | undefined) => {
    closeAnd(() => {
      updateIndicator(indicator.id, { maOverlayPeriod: period }, paneId);
      pushToast(
        period ? `Added SMA(${period}) on ${shortName}` : `Removed MA on ${shortName}`,
        period
          ? `Smoothed ${period}-period moving average plotted directly on ${indicator.name}`
          : `Removed smoothing MA line from ${indicator.name}`,
        'success'
      );
    });
  };

  const scaleLabel =
    currentScale === 'left'
      ? 'now left'
      : currentScale === 'none'
      ? 'now no scale'
      : 'now right';

  const subPosClass = menuPos.subLeft
    ? 'right-full mr-0.5'
    : 'left-full ml-0.5';

  const menuPortal =
    menuOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            style={{ top: menuPos.top, left: menuPos.left, width: MENU_WIDTH }}
            className="tv-popover fixed z-[100] rounded-lg border border-tv-border py-1.5 text-[12.5px] text-tv-text shadow-2xl select-none"
          >
            {/* 1. Add alert on Indicator */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() =>
                closeAnd(() => {
                  const val =
                    typeof latestValue === 'number' && Number.isFinite(latestValue)
                      ? Number(latestValue.toFixed(2))
                      : 0;
                  openAlertModalAtPrice(val);
                  pushToast(
                    `Alert on ${shortName}`,
                    `Prefilled alert dialog with ${indicator.name}${val ? ` (${val})` : ''}`,
                    'info'
                  );
                })
              }
              className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <span className="flex items-center gap-2.5 truncate">
                <AlarmClockPlus className="h-4 w-4 shrink-0 text-tv-muted" />
                <span className="truncate">Add alert on {shortName}...</span>
              </span>
              <span className="ml-2 shrink-0 text-[11px] text-tv-muted">⌥ A</span>
            </button>

            {/* 2. Add indicator/strategy on Indicator */}
            <div
              className="relative"
              onMouseEnter={() => setActiveSub('add_on')}
            >
              <button
                type="button"
                onClick={() =>
                  closeAnd(() => {
                    if (indicator.pane === 'sub') {
                      toggleSubMaOverlay(indicator.maOverlayPeriod ? undefined : 14);
                    } else {
                      setIndicatorsModalOpen(true);
                    }
                  })
                }
                className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <LineChart className="h-4 w-4 shrink-0 text-tv-muted" />
                  <span className="truncate">Add indicator/strategy on {shortName}...</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-tv-muted" />
              </button>

              {activeSub === 'add_on' && (
                <div
                  className={`tv-popover absolute top-0 ${subPosClass} z-[110] w-[225px] rounded-lg border border-tv-border py-1 text-[12px] shadow-2xl`}
                >
                  {indicator.pane === 'sub' && (
                    <>
                      <button
                        type="button"
                        onClick={() => toggleSubMaOverlay(14)}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-tv-hover"
                      >
                        <span>SMA (14) on {shortName}</span>
                        {indicator.maOverlayPeriod === 14 && (
                          <Check className="h-3.5 w-3.5 text-tv-blue" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSubMaOverlay(9)}
                        className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-tv-hover"
                      >
                        <span>SMA (9) on {shortName}</span>
                        {indicator.maOverlayPeriod === 9 && (
                          <Check className="h-3.5 w-3.5 text-tv-blue" />
                        )}
                      </button>
                      {indicator.maOverlayPeriod && (
                        <button
                          type="button"
                          onClick={() => toggleSubMaOverlay(undefined)}
                          className="flex w-full items-center px-3 py-1.5 text-left text-tv-red hover:bg-tv-hover"
                        >
                          Remove MA overlay
                        </button>
                      )}
                      <div className="my-1 border-t border-tv-border" />
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => closeAnd(() => setIndicatorsModalOpen(true))}
                    className="flex w-full items-center px-3 py-1.5 text-left hover:bg-tv-hover"
                  >
                    Open Indicators &amp; Strategies...
                  </button>
                </div>
              )}
            </div>

            {/* 3. Add this indicator to entire layout */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() => closeAnd(() => addIndicatorToEntireLayout(indicator))}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <span className="h-4 w-4 shrink-0" />
              <span>Add this indicator to entire layout</span>
            </button>

            {/* 4. Add / Remove from favorites */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() => closeAnd(() => toggleFavoriteIndicator(indicator.type))}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <Star
                className={`h-4 w-4 shrink-0 ${
                  isFavorite ? 'fill-amber-400 text-amber-400' : 'text-tv-muted'
                }`}
              />
              <span>
                {isFavorite
                  ? 'Remove this indicator from favorites'
                  : 'Add this indicator to favorites'}
              </span>
            </button>

            <div className="my-1 border-t border-tv-border" />

            {/* 5. Visual order > */}
            <div
              className="relative"
              onMouseEnter={() => setActiveSub('visual_order')}
            >
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
              >
                <span className="flex items-center gap-2.5">
                  <Layers className="h-4 w-4 shrink-0 text-tv-muted" />
                  <span>Visual order</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-tv-muted" />
              </button>

              {activeSub === 'visual_order' && (
                <div
                  className={`tv-popover absolute top-0 ${subPosClass} z-[110] w-[180px] rounded-lg border border-tv-border py-1 text-[12px] shadow-2xl`}
                >
                  {(
                    [
                      { id: 'front', label: 'Bring to front' },
                      { id: 'back', label: 'Send to back' },
                      { id: 'forward', label: 'Bring forward' },
                      { id: 'backward', label: 'Send backward' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        closeAnd(() => {
                          reorderIndicator(indicator.id, item.id, paneId);
                          pushToast('Visual Order', `${indicator.name}: ${item.label}`, 'info');
                        })
                      }
                      className="flex w-full items-center px-3 py-1.5 text-left hover:bg-tv-hover"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 6. Visibility on intervals > */}
            <div
              className="relative"
              onMouseEnter={() => setActiveSub('visibility')}
            >
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
              >
                <span className="flex items-center gap-2.5">
                  <span className="h-4 w-4 shrink-0" />
                  <span>Visibility on intervals</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-tv-muted" />
              </button>

              {activeSub === 'visibility' && (
                <div
                  className={`tv-popover absolute top-0 ${subPosClass} z-[110] w-[220px] rounded-lg border border-tv-border py-1 text-[12px] shadow-2xl`}
                >
                  {(
                    [
                      { id: 'current_and_below', label: `Current (${timeframe}) and below` },
                      { id: 'current_and_above', label: `Current (${timeframe}) and above` },
                      { id: 'current_only', label: `Current (${timeframe}) only` },
                      { id: 'all', label: 'All intervals (Default)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVisRule(opt.id)}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-tv-hover"
                    >
                      <span>{opt.label}</span>
                      {currentVisMode === opt.id && (
                        <Check className="h-3.5 w-3.5 text-tv-blue" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 7. Move to > */}
            <div
              className="relative"
              onMouseEnter={() => setActiveSub('move_to')}
            >
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
              >
                <span className="flex items-center gap-2.5">
                  <MoveVertical className="h-4 w-4 shrink-0 text-tv-muted" />
                  <span>Move to</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-tv-muted" />
              </button>

              {activeSub === 'move_to' && (
                <div
                  className={`tv-popover absolute top-0 ${subPosClass} z-[110] w-[205px] rounded-lg border border-tv-border py-1 text-[12px] shadow-2xl`}
                >
                  {indicator.pane === 'sub' ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          closeAnd(() => moveIndicatorPane(indicator.id, 'main', paneId))
                        }
                        className="flex w-full items-center px-3 py-1.5 text-left hover:bg-tv-hover"
                      >
                        Existing pane above (Main)
                      </button>
                      {canMoveUp && (
                        <button
                          type="button"
                          onClick={() =>
                            closeAnd(() => moveIndicatorPane(indicator.id, 'up', paneId))
                          }
                          className="flex w-full items-center px-3 py-1.5 text-left hover:bg-tv-hover"
                        >
                          Move pane up
                        </button>
                      )}
                      {canMoveDown && (
                        <button
                          type="button"
                          onClick={() =>
                            closeAnd(() => moveIndicatorPane(indicator.id, 'down', paneId))
                          }
                          className="flex w-full items-center px-3 py-1.5 text-left hover:bg-tv-hover"
                        >
                          Move pane down
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        closeAnd(() => moveIndicatorPane(indicator.id, 'sub', paneId))
                      }
                      className="flex w-full items-center px-3 py-1.5 text-left hover:bg-tv-hover"
                    >
                      New pane below
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 8. Pin to scale (now right) > */}
            <div
              className="relative"
              onMouseEnter={() => setActiveSub('pin_scale')}
            >
              <button
                type="button"
                className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
              >
                <span className="flex items-center gap-2.5 truncate">
                  <ArrowUpDown className="h-4 w-4 shrink-0 text-tv-muted" />
                  <span className="truncate">Pin to scale ({scaleLabel})</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-tv-muted" />
              </button>

              {activeSub === 'pin_scale' && (
                <div
                  className={`tv-popover absolute top-0 ${subPosClass} z-[110] w-[200px] rounded-lg border border-tv-border py-1 text-[12px] shadow-2xl`}
                >
                  {(
                    [
                      { id: 'left', label: 'Pin to new left scale' },
                      { id: 'right', label: 'Pin to right scale' },
                      { id: 'none', label: 'No scale (full screen)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScalePin(opt.id)}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-tv-hover"
                    >
                      <span>{opt.label}</span>
                      {currentScale === opt.id && (
                        <Check className="h-3.5 w-3.5 text-tv-blue" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="my-1 border-t border-tv-border" />

            {/* 9. About this script... */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() => closeAnd(() => setAboutIndicator(indicator))}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <span className="h-4 w-4 shrink-0" />
              <span>About this script...</span>
            </button>

            {/* 10. Source code... */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() => closeAnd(() => openIndicatorSourceCode(indicator))}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <span className="h-4 w-4 shrink-0" />
              <span>Source code...</span>
            </button>

            <div className="my-1 border-t border-tv-border" />

            {/* 11. Copy */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() => closeAnd(() => duplicateIndicator(indicator.id, paneId))}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <span className="flex items-center gap-2.5">
                <Copy className="h-4 w-4 shrink-0 text-tv-muted" />
                <span>Copy</span>
              </span>
              <span className="text-[11px] text-tv-muted">⌘ C</span>
            </button>

            {/* 12. Hide / Show */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() =>
                closeAnd(() => toggleIndicatorVisibility(indicator.id, paneId))
              }
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              {indicator.visible ? (
                <EyeOff className="h-4 w-4 shrink-0 text-tv-muted" />
              ) : (
                <Eye className="h-4 w-4 shrink-0 text-tv-muted" />
              )}
              <span>{indicator.visible ? 'Hide' : 'Show'}</span>
            </button>

            {/* 13. Remove */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() => closeAnd(() => removeIndicator(indicator.id, paneId))}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-tv-hover hover:text-tv-red"
            >
              <span className="flex items-center gap-2.5">
                <Trash2 className="h-4 w-4 shrink-0 text-tv-muted" />
                <span>Remove</span>
              </span>
              <Delete className="h-3.5 w-3.5 text-tv-muted" />
            </button>

            <div className="my-1 border-t border-tv-border" />

            {/* 14. Object tree */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() => closeAnd(() => openObjectTree())}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <span className="h-4 w-4 shrink-0" />
              <span>Object tree</span>
            </button>

            <div className="my-1 border-t border-tv-border" />

            {/* 15. Settings... */}
            <button
              type="button"
              onMouseEnter={() => setActiveSub(null)}
              onClick={() =>
                closeAnd(() => {
                  onSelectPane();
                  setEditingIndicatorId(indicator.id);
                })
              }
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-tv-hover"
            >
              <Settings className="h-4 w-4 shrink-0 text-tv-muted" />
              <span>Settings...</span>
            </button>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        className={`flex items-center gap-0.5 transition-opacity ${
          alwaysVisible || menuOpen
            ? 'opacity-100'
            : 'touch-reveal opacity-0 group-hover:opacity-100'
        }`}
      >
        <button
          type="button"
          title={indicator.visible ? 'Hide' : 'Show'}
          onClick={(e) => {
            e.stopPropagation();
            toggleIndicatorVisibility(indicator.id, paneId);
          }}
          className="rounded p-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
        >
          {indicator.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
        </button>
        <button
          type="button"
          title="Settings"
          onClick={(e) => {
            e.stopPropagation();
            onSelectPane();
            setEditingIndicatorId(indicator.id);
          }}
          className="rounded p-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-blue"
        >
          <Settings className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Source code"
          onClick={(e) => {
            e.stopPropagation();
            openIndicatorSourceCode(indicator);
          }}
          className="rounded p-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
        >
          <Code2 className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Remove"
          onClick={(e) => {
            e.stopPropagation();
            removeIndicator(indicator.id, paneId);
          }}
          className="rounded p-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-red"
        >
          <Trash2 className="h-3 w-3" />
        </button>
        <button
          ref={btnRef}
          type="button"
          title="More"
          onClick={openMenu}
          className={`rounded p-0.5 transition-colors ${
            menuOpen
              ? 'bg-tv-blue/20 text-tv-blue'
              : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
          }`}
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </div>
      {menuPortal}
    </>
  );
}
