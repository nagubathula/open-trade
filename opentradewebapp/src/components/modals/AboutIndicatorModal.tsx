'use client';

import React from 'react';
import { useTrading } from '@/lib/store';
import { INDICATOR_SCRIPT_META } from '@/lib/indicatorScripts';
import { BookOpen, Code2, Settings, Star, X } from 'lucide-react';

export function AboutIndicatorModal() {
  const {
    aboutIndicator,
    setAboutIndicator,
    openIndicatorSourceCode,
    setEditingIndicatorId,
    favoriteIndicators,
    toggleFavoriteIndicator,
  } = useTrading();

  if (!aboutIndicator) return null;

  const meta = INDICATOR_SCRIPT_META[aboutIndicator.type];
  const displayTitle =
    aboutIndicator.type === 'PINE_SCRIPT' ? aboutIndicator.name : meta.title;
  const displayVersion =
    aboutIndicator.type === 'PINE_SCRIPT'
      ? `Pine v${aboutIndicator.pineVersion ?? 6} (OpenScript)`
      : meta.pineVersion;
  const isFav = favoriteIndicators.includes(aboutIndicator.type);
  const paramEntries = Object.entries(aboutIndicator.params);

  return (
    <div
      onClick={() => setAboutIndicator(null)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover w-[92vw] max-w-[460px] overflow-hidden rounded-lg border border-tv-border text-xs shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-tv-blue" />
            <div>
              <h3 className="text-[14px] font-bold text-tv-text">{displayTitle}</h3>
              <div className="text-[11px] text-tv-muted">
                {meta.author} · {displayVersion}
              </div>
            </div>
          </div>
          <button
            onClick={() => setAboutIndicator(null)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-tv-border bg-tv-surface2 px-2.5 py-0.5 text-[11px] font-semibold text-tv-text"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: aboutIndicator.color }}
              />
              {aboutIndicator.name}
            </span>
            <span className="rounded-full bg-tv-blue/15 px-2 py-0.5 text-[10.5px] font-semibold text-tv-blue">
              {meta.category}
            </span>
            <span className="rounded-full bg-tv-surface2 px-2 py-0.5 text-[10.5px] text-tv-muted">
              {aboutIndicator.pane === 'main' ? 'Overlay (Main Chart)' : 'Separate Pane'}
            </span>
          </div>

          <p className="leading-relaxed text-tv-text">{meta.summary}</p>

          <div className="rounded-md border border-tv-border bg-tv-bg p-2.5">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
              Formula
            </div>
            <div className="font-mono text-[11.5px] text-tv-blue">{meta.formula}</div>
          </div>

          <div>
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
              Trading Usage
            </div>
            <p className="leading-relaxed text-tv-muted">{meta.usage}</p>
          </div>

          {paramEntries.length > 0 && (
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                Active Inputs
              </div>
              <div className="flex flex-wrap gap-1.5">
                {paramEntries.map(([k, v]) => (
                  <span
                    key={k}
                    className="rounded border border-tv-border bg-tv-surface2 px-2 py-0.5 text-[11px] text-tv-text tabular-nums"
                  >
                    <span className="text-tv-muted">{k}:</span> {v}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-tv-border px-4 py-3">
          <button
            type="button"
            onClick={() => toggleFavoriteIndicator(aboutIndicator.type)}
            className="flex items-center gap-1.5 rounded border border-tv-border px-2.5 py-1.5 text-tv-text hover:bg-tv-hover"
          >
            <Star
              className={`h-3.5 w-3.5 ${
                isFav ? 'fill-amber-400 text-amber-400' : 'text-tv-muted'
              }`}
            />
            <span>{isFav ? 'Favorited' : 'Add to Favorites'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const target = aboutIndicator;
                setAboutIndicator(null);
                openIndicatorSourceCode(target);
              }}
              className="flex items-center gap-1.5 rounded border border-tv-border px-3 py-1.5 font-medium text-tv-text hover:bg-tv-hover"
            >
              <Code2 className="h-3.5 w-3.5" />
              Source code
            </button>
            <button
              type="button"
              onClick={() => {
                const id = aboutIndicator.id;
                setAboutIndicator(null);
                setEditingIndicatorId(id);
              }}
              className="flex items-center gap-1.5 rounded bg-tv-blue px-3 py-1.5 font-semibold text-white hover:bg-tv-blueHover"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
