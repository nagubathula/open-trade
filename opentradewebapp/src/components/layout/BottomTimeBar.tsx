'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTrading } from '@/lib/store';
import {
  formatClockInTimezone,
  getBrowserTimezone,
  getTimezoneDisplayLabel,
  getTimezoneOffsetLabel,
  getTimezoneShortName,
  TIMEZONE_OPTIONS,
  TimezoneOption,
} from '@/lib/timezone';
import { CalendarDays, Check, ChevronDown, Globe, Search, Star } from 'lucide-react';

const RANGES = ['1D', '5D', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'All'];

export function BottomTimeBar() {
  const {
    priceScaleMode,
    setPriceScaleMode,
    requestRange,
    setGoToDateModalOpen,
    timezone,
    resolvedTimezone,
    setTimezone,
    favoriteTimezones,
    toggleFavoriteTimezone,
  } = useTrading();
  const [activeRange, setActiveRange] = useState<string>('1Y');
  const [clock, setClock] = useState<string>('');
  const [tzMenuOpen, setTzMenuOpen] = useState<boolean>(false);
  const [tzQuery, setTzQuery] = useState<string>('');
  const [browserTz, setBrowserTz] = useState<string>('UTC');
  const tzRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setBrowserTz(getBrowserTimezone());
  }, []);

  useEffect(() => {
    const update = () => {
      setClock(formatClockInTimezone(resolvedTimezone));
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [resolvedTimezone]);

  useEffect(() => {
    if (!tzMenuOpen) {
      setTzQuery('');
      return;
    }
    const onDown = (e: PointerEvent) => {
      if (tzRef.current && !tzRef.current.contains(e.target as Node)) {
        setTzMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [tzMenuOpen]);

  const currentShortName = getTimezoneShortName(timezone, resolvedTimezone);
  const currentDisplayLabel = getTimezoneDisplayLabel(timezone, resolvedTimezone);
  const currentOffset = getTimezoneOffsetLabel(resolvedTimezone);
  const isCurrentFavorite = favoriteTimezones.includes(timezone);

  const favoriteOptions = useMemo(() => {
    const map = new Map(TIMEZONE_OPTIONS.map((o) => [o.id, o]));
    return favoriteTimezones
      .map((id) => map.get(id))
      .filter((o): o is TimezoneOption => Boolean(o));
  }, [favoriteTimezones]);

  const filteredOptions = useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    if (!q) return TIMEZONE_OPTIONS;
    return TIMEZONE_OPTIONS.filter((opt) => {
      const targetTz = opt.id === 'local' ? browserTz : opt.id;
      const offsetStr = getTimezoneOffsetLabel(targetTz).toLowerCase();
      return (
        opt.label.toLowerCase().includes(q) ||
        opt.shortName.toLowerCase().includes(q) ||
        opt.region.toLowerCase().includes(q) ||
        targetTz.toLowerCase().includes(q) ||
        offsetStr.includes(q)
      );
    });
  }, [tzQuery, browserTz]);

  const filteredFavorites = useMemo(
    () => filteredOptions.filter((opt) => favoriteTimezones.includes(opt.id)),
    [filteredOptions, favoriteTimezones]
  );

  const renderTimezoneRow = (opt: TimezoneOption) => {
    const isActive = timezone === opt.id;
    const isFav = favoriteTimezones.includes(opt.id);
    const targetTz = opt.id === 'local' ? browserTz : opt.id;
    const offsetStr = getTimezoneOffsetLabel(targetTz);

    return (
      <div
        key={opt.id}
        onClick={() => {
          setTimezone(opt.id);
          setTzMenuOpen(false);
        }}
        className={`group flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-left text-[12px] transition-colors ${
          isActive
            ? 'bg-tv-blue/15 text-tv-blue font-semibold'
            : 'text-tv-text hover:bg-tv-hover'
        }`}
      >
        <div className="flex min-w-0 flex-col pr-2">
          <span className="truncate">{opt.label}</span>
          <span className="truncate text-[10px] text-tv-muted">{targetTz}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="text-[10.5px] text-tv-muted tabular-nums">{offsetStr}</span>
          {isActive && <Check className="h-3.5 w-3.5 text-tv-blue" />}
          <button
            type="button"
            title={isFav ? 'Remove timezone from favorites' : 'Add timezone to favorites'}
            onClick={(e) => {
              e.stopPropagation();
              toggleFavoriteTimezone(opt.id);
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
  };

  return (
    <div className="flex h-[30px] w-full shrink-0 items-center justify-between border-t border-tv-border bg-tv-surface px-2 text-[11.5px] text-tv-muted">
      {/* Left: Quick Date Ranges */}
      <div className="no-scrollbar flex items-center gap-0.5 overflow-x-auto">
        {RANGES.map((r) => (
          <button
            key={r}
            onClick={() => {
              setActiveRange(r);
              requestRange(r);
            }}
            className={`rounded px-2 py-0.5 font-medium transition-colors ${
              activeRange === r
                ? 'text-tv-blue bg-tv-blue/10'
                : 'text-tv-text hover:bg-tv-hover'
            }`}
          >
            {r}
          </button>
        ))}
        <div className="mx-1 h-3.5 w-px bg-tv-border" />
        <button
          title="Go to Date (Alt+G)"
          onClick={() => setGoToDateModalOpen(true)}
          className="rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
        >
          <CalendarDays className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Right: Favorite Timezones + Current Timezone Clock + Scale Modes (%, log, auto) */}
      <div className="flex items-center gap-1.5">
        {/* Quick-switch Favorite Timezone Pills */}
        {favoriteOptions.length > 0 && (
          <div className="hidden items-center gap-0.5 lg:flex">
            {favoriteOptions.map((opt) => {
              const isActive = timezone === opt.id;
              const pillLabel =
                opt.id === 'local'
                  ? getTimezoneShortName('local', browserTz)
                  : opt.shortName;
              const targetTz = opt.id === 'local' ? browserTz : opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimezone(opt.id)}
                  title={`${opt.label} (${targetTz} · ${getTimezoneOffsetLabel(targetTz)})`}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'bg-tv-blue/10 text-tv-blue font-semibold'
                      : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                  }`}
                >
                  {pillLabel}
                </button>
              );
            })}
            <div className="mx-0.5 h-3.5 w-px bg-tv-border" />
          </div>
        )}

        {/* Current Timezone Indicator + Selector Dropdown */}
        <div ref={tzRef} className="relative">
          <button
            type="button"
            onClick={() => setTzMenuOpen((v) => !v)}
            title={`Current Timezone: ${currentDisplayLabel} (${resolvedTimezone} · ${currentOffset}) — click to change or favorite`}
            className={`flex items-center gap-1 rounded px-1.5 py-0.5 tabular-nums transition-colors ${
              tzMenuOpen
                ? 'bg-tv-blue/15 text-tv-blue'
                : 'text-tv-text hover:bg-tv-hover'
            }`}
          >
            <Globe className="h-3 w-3 shrink-0 text-tv-blue" />
            <span className="font-semibold text-tv-text">{currentShortName}</span>
            <span className="hidden text-tv-muted sm:inline">·</span>
            <span className="hidden sm:inline">{clock || '...'}</span>
            <span className="text-[10.5px] text-tv-muted sm:hidden">({currentOffset})</span>
            <ChevronDown className="h-3 w-3 text-tv-muted" />
          </button>

          {tzMenuOpen && (
            <div className="tv-popover absolute bottom-full right-0 z-50 mb-1.5 w-[295px] overflow-hidden rounded-lg border border-tv-border shadow-2xl">
              {/* Current Active Timezone Banner */}
              <div className="border-b border-tv-border bg-tv-surface2/50 px-3 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-tv-muted">
                    Current Timezone
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleFavoriteTimezone(timezone)}
                    title={isCurrentFavorite ? 'Unfavorite current timezone' : 'Favorite current timezone'}
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                      isCurrentFavorite
                        ? 'bg-amber-400/15 text-amber-400'
                        : 'text-tv-muted hover:bg-tv-hover hover:text-amber-400'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${isCurrentFavorite ? 'fill-amber-400' : ''}`} />
                    <span>{isCurrentFavorite ? 'Favorited' : 'Favorite'}</span>
                  </button>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2">
                  <span className="truncate text-[12.5px] font-semibold text-tv-text">
                    {currentDisplayLabel}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-tv-blue tabular-nums">
                    {currentOffset}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-tv-muted">
                  <span className="truncate">{resolvedTimezone}</span>
                  <span className="shrink-0 tabular-nums">{clock}</span>
                </div>
              </div>

              {/* Search Filter */}
              <div className="border-b border-tv-border px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 rounded border border-tv-border bg-tv-bg px-2 py-1 focus-within:border-tv-blue">
                  <Search className="h-3 w-3 shrink-0 text-tv-muted" />
                  <input
                    value={tzQuery}
                    onChange={(e) => setTzQuery(e.target.value)}
                    placeholder="Search timezone or city..."
                    className="w-full bg-transparent text-[11.5px] text-tv-text outline-none placeholder:text-tv-muted"
                  />
                </div>
              </div>

              {/* Favorites + All Timezones List */}
              <div className="max-h-[290px] overflow-y-auto py-1">
                {filteredFavorites.length > 0 && (
                  <div className="mb-1 border-b border-tv-border pb-1">
                    <div className="flex items-center gap-1 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                      <Star className="h-2.5 w-2.5 fill-amber-400" />
                      Favorites
                    </div>
                    {filteredFavorites.map(renderTimezoneRow)}
                  </div>
                )}

                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-tv-muted">
                  All Timezones
                </div>
                {filteredOptions.length > 0 ? (
                  filteredOptions.map(renderTimezoneRow)
                ) : (
                  <div className="px-3 py-3 text-center text-[11px] text-tv-muted">
                    No timezones match &ldquo;{tzQuery}&rdquo;
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="hidden h-3.5 w-px bg-tv-border sm:block" />
        <button
          onClick={() =>
            setPriceScaleMode(priceScaleMode === 'percentage' ? 'normal' : 'percentage')
          }
          title="Percentage Price Scale"
          className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
            priceScaleMode === 'percentage'
              ? 'text-tv-blue bg-tv-blue/10'
              : 'text-tv-text hover:bg-tv-hover'
          }`}
        >
          %
        </button>
        <button
          onClick={() => setPriceScaleMode(priceScaleMode === 'log' ? 'normal' : 'log')}
          title="Logarithmic Price Scale"
          className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
            priceScaleMode === 'log'
              ? 'text-tv-blue bg-tv-blue/10'
              : 'text-tv-text hover:bg-tv-hover'
          }`}
        >
          log
        </button>
        <button
          onClick={() => {
            setPriceScaleMode('normal');
            requestRange('All');
          }}
          title="Auto Fits Data To Screen"
          className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
            priceScaleMode === 'normal'
              ? 'text-tv-blue bg-tv-blue/10'
              : 'text-tv-text hover:bg-tv-hover'
          }`}
        >
          auto
        </button>
      </div>
    </div>
  );
}
