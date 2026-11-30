'use client';

import React, { useEffect, useState } from 'react';
import { useTrading } from '@/lib/store';
import { formatDateTimeInTimezone } from '@/lib/timezone';
import {
  GripVertical,
  Link2,
  Pause,
  Play,
  Scissors,
  SkipBack,
  SkipForward,
  Unlink,
  X,
} from 'lucide-react';

const SPEEDS = [0.5, 1, 2, 3, 5, 10, 20];

function formatReplayDate(ts: number | null, tz: string): string {
  if (!ts) return 'Select a bar…';
  return formatDateTimeInTimezone(ts, tz);
}

export function ReplayControlBar({ visibleChartCount }: { visibleChartCount: number }) {
  const {
    resolvedTimezone,
    replayActive,
    replayPickMode,
    replayPlaying,
    replayTimestamp,
    replayHoverTimestamp,
    replaySyncAllCharts,
    setReplaySyncAllCharts,
    replaySpeed,
    replayBounds,
    enterReplayPickMode,
    toggleReplayPlay,
    stepReplayForward,
    stepReplayBackward,
    setReplaySpeed,
    setReplayTimestamp,
    stopReplay,
  } = useTrading();

  const [offset, setOffset] = useState({ x: 0, y: 0 });

  // TradingView Bar Replay keyboard shortcuts: Shift+Right (Step Forward), Shift+Left (Step Back), Shift+Down (Play/Pause)
  useEffect(() => {
    if (!replayActive) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        stepReplayForward();
      } else if (e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        stepReplayBackward();
      } else if (e.shiftKey && e.key === 'ArrowDown') {
        e.preventDefault();
        toggleReplayPlay();
      } else if (e.key === 'Escape' && replayPickMode) {
        e.preventDefault();
        if (replayTimestamp === null) stopReplay();
        else setReplayTimestamp(replayTimestamp);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    replayActive,
    replayPickMode,
    replayTimestamp,
    stepReplayForward,
    stepReplayBackward,
    toggleReplayPlay,
    stopReplay,
    setReplayTimestamp,
  ]);

  if (!replayActive) return null;

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = offset.x;
    const origY = offset.y;
    const onMove = (ev: PointerEvent) => {
      setOffset({
        x: origX + (ev.clientX - startX),
        y: origY + (ev.clientY - startY),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const activeTs = replayPickMode
    ? replayHoverTimestamp ?? replayTimestamp
    : replayTimestamp ?? replayBounds.maxTime;
  const sliderVal = Math.max(
    replayBounds.minTime,
    Math.min(replayBounds.maxTime, activeTs ?? replayBounds.maxTime)
  );

  return (
    <div
      style={{
        transform: `translate(calc(-50% + ${offset.x}px), ${offset.y}px)`,
      }}
      className="tv-popover absolute bottom-4 left-1/2 z-40 flex max-w-[96%] flex-wrap items-center gap-1.5 rounded-lg border border-tv-blue/40 px-2.5 py-1.5 text-xs shadow-2xl"
    >
      {/* Drag Handle */}
      <div
        onPointerDown={startDrag}
        title="Drag Replay Toolbar"
        className="flex cursor-grab touch-none items-center p-1 text-tv-muted hover:text-tv-text active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </div>

      {/* TradingView Jump To / Cut Bar Button */}
      <button
        onClick={enterReplayPickMode}
        title="Jump to any bar on any chart (Cut Line)"
        className={`flex items-center gap-1 rounded px-2 py-1 font-semibold transition-colors ${
          replayPickMode
            ? 'bg-tv-red text-white'
            : 'bg-tv-surface2 text-tv-text hover:bg-tv-hover'
        }`}
      >
        <Scissors className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{replayPickMode ? 'Click Chart…' : 'Jump to'}</span>
      </button>

      <div className="h-4 w-px bg-tv-border" />

      {/* Step Back / Play-Pause / Step Forward */}
      <button
        title="Step Back (Shift+←)"
        onClick={stepReplayBackward}
        className="rounded p-1.5 text-tv-text transition-colors hover:bg-tv-hover"
      >
        <SkipBack className="h-3.5 w-3.5" />
      </button>

      <button
        title={replayPlaying ? 'Pause (Shift+↓)' : 'Play (Shift+↓)'}
        onClick={toggleReplayPlay}
        className="flex h-7 w-7 items-center justify-center rounded bg-tv-blue text-white transition-colors hover:bg-tv-blueHover"
      >
        {replayPlaying ? (
          <Pause className="h-3.5 w-3.5" />
        ) : (
          <Play className="ml-0.5 h-3.5 w-3.5" />
        )}
      </button>

      <button
        title="Step Forward (Shift+→)"
        onClick={stepReplayForward}
        className="rounded p-1.5 text-tv-text transition-colors hover:bg-tv-hover"
      >
        <SkipForward className="h-3.5 w-3.5" />
      </button>

      {/* Speed Selector */}
      <select
        title="Replay Speed (updates per second)"
        value={replaySpeed}
        onChange={(e) => setReplaySpeed(Number(e.target.value))}
        className="rounded border border-tv-border bg-tv-bg px-1.5 py-1 text-[11px] font-semibold text-tv-text outline-none focus:border-tv-blue"
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}x
          </option>
        ))}
      </select>

      <div className="hidden h-4 w-px bg-tv-border md:block" />

      {/* Synchronized Timeline Scrubber */}
      <div className="hidden items-center gap-2 md:flex">
        <input
          type="range"
          min={replayBounds.minTime}
          max={replayBounds.maxTime}
          value={sliderVal}
          onChange={(e) => setReplayTimestamp(Number(e.target.value))}
          title="Scrub synchronized replay timeline across all charts"
          className="h-1.5 w-28 cursor-pointer accent-tv-blue lg:w-40"
        />
        <span className="min-w-[116px] rounded bg-tv-bg px-2 py-0.5 text-center text-[11px] font-semibold text-tv-text tabular-nums">
          {formatReplayDate(activeTs, resolvedTimezone)}
        </span>
      </div>

      {/* Synchronized Multi-Chart Toggle Pill */}
      {visibleChartCount > 1 && (
        <button
          onClick={() => setReplaySyncAllCharts(!replaySyncAllCharts)}
          title={
            replaySyncAllCharts
              ? `All ${visibleChartCount} charts are synchronized on the same timeline`
              : 'Replay active chart only (click to sync all charts)'
          }
          className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
            replaySyncAllCharts
              ? 'bg-tv-blue/15 text-tv-blue'
              : 'bg-tv-surface2 text-tv-muted hover:text-tv-text'
          }`}
        >
          {replaySyncAllCharts ? (
            <Link2 className="h-3.5 w-3.5" />
          ) : (
            <Unlink className="h-3.5 w-3.5" />
          )}
          <span>
            {replaySyncAllCharts ? `Sync ${visibleChartCount}/${visibleChartCount}` : '1 Chart'}
          </span>
        </button>
      )}

      <div className="h-4 w-px bg-tv-border" />

      {/* Jump to Real-Time / Close Replay */}
      <button
        onClick={stopReplay}
        title="Jump to Real-Time & Exit Replay"
        className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-tv-red transition-colors hover:bg-tv-red/15"
      >
        <X className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Real-Time</span>
      </button>
    </div>
  );
}
