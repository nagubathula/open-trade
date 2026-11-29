-- ============================================================================
-- OpenTrade Supabase Database Schema & Row Level Security (RLS)
-- Run this entire script in your Supabase Dashboard -> SQL Editor -> New Query
-- Safe to re-run (idempotent).
-- ============================================================================

-- 1. Helper trigger function to auto-update `updated_at` timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. User Profiles (1:1 with auth.users)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  username text unique,
  avatar_url text not null default '',
  plan text not null default 'pro_free',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ============================================================================
-- 3. User Workspaces (1:1 per user: preferences, watchlist, indicators, layout)
-- ============================================================================
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'dark',
  timezone text not null default 'local',
  layout_mode text not null default '1',
  active_layout_name text not null default 'OpenTrade',
  panes jsonb not null default '[]'::jsonb,
  watchlist jsonb not null default '[]'::jsonb,
  watchlist_flags jsonb not null default '{}'::jsonb,
  indicators jsonb not null default '[]'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  sync_prefs jsonb not null default '{}'::jsonb,
  oi_profile jsonb not null default '{}'::jsonb,
  favorite_timeframes jsonb not null default '[]'::jsonb,
  custom_timeframes jsonb not null default '[]'::jsonb,
  favorite_timezones jsonb not null default '[]'::jsonb,
  favorite_tools jsonb not null default '[]'::jsonb,
  favorite_chart_types jsonb not null default '[]'::jsonb,
  favorite_indicators jsonb not null default '[]'::jsonb,
  finnhub_api_key text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_workspaces_updated_at on public.user_workspaces;
create trigger trg_user_workspaces_updated_at
  before update on public.user_workspaces
  for each row execute function public.set_updated_at();

alter table public.user_workspaces enable row level security;

drop policy if exists "Users can manage own workspace" on public.user_workspaces;
create policy "Users can manage own workspace"
  on public.user_workspaces for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 4. Saved Multi-Chart Layouts (1:N per user)
-- ============================================================================
create table if not exists public.saved_layouts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  layout_mode text not null default '1',
  panes jsonb not null default '[]'::jsonb,
  indicators jsonb not null default '[]'::jsonb,
  saved_at bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_saved_layouts_user_saved_at
  on public.saved_layouts (user_id, saved_at desc);

drop trigger if exists trg_saved_layouts_updated_at on public.saved_layouts;
create trigger trg_saved_layouts_updated_at
  before update on public.saved_layouts
  for each row execute function public.set_updated_at();

alter table public.saved_layouts enable row level security;

drop policy if exists "Users can manage own saved layouts" on public.saved_layouts;
create policy "Users can manage own saved layouts"
  on public.saved_layouts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 5. Chart Drawings (1:N per user, indexed by symbol)
-- ============================================================================
create table if not exists public.chart_drawings (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  symbol text not null,
  pane_id text,
  type text not null,
  data jsonb not null,
  created_at bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_chart_drawings_user_symbol
  on public.chart_drawings (user_id, symbol);

drop trigger if exists trg_chart_drawings_updated_at on public.chart_drawings;
create trigger trg_chart_drawings_updated_at
  before update on public.chart_drawings
  for each row execute function public.set_updated_at();

alter table public.chart_drawings enable row level security;

drop policy if exists "Users can manage own chart drawings" on public.chart_drawings;
create policy "Users can manage own chart drawings"
  on public.chart_drawings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 6. Price Alerts (1:N per user)
-- ============================================================================
create table if not exists public.price_alerts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  symbol text not null,
  condition text not null,
  price double precision not null,
  name text not null,
  message text not null default '',
  webhook_url text,
  play_sound boolean not null default true,
  active boolean not null default true,
  triggered boolean not null default false,
  triggered_at bigint,
  created_at bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_price_alerts_user_symbol
  on public.price_alerts (user_id, symbol);

drop trigger if exists trg_price_alerts_updated_at on public.price_alerts;
create trigger trg_price_alerts_updated_at
  before update on public.price_alerts
  for each row execute function public.set_updated_at();

alter table public.price_alerts enable row level security;

drop policy if exists "Users can manage own price alerts" on public.price_alerts;
create policy "Users can manage own price alerts"
  on public.price_alerts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 7. Pine Scripts (1:N per user: custom v5/v6 indicators & strategies)
-- ============================================================================
create table if not exists public.pine_scripts (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  code text not null,
  kind text not null default 'indicator',
  overlay boolean not null default true,
  version smallint not null default 6,
  updated_at bigint not null,
  primary key (user_id, id)
);

create index if not exists idx_pine_scripts_user_updated
  on public.pine_scripts (user_id, updated_at desc);

alter table public.pine_scripts enable row level security;

drop policy if exists "Users can manage own pine scripts" on public.pine_scripts;
create policy "Users can manage own pine scripts"
  on public.pine_scripts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 8. Trade Journal Notes (1:N per user)
-- ============================================================================
create table if not exists public.journal_notes (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  symbol text not null,
  timeframe text not null,
  price double precision not null,
  title text not null,
  body text not null default '',
  bias text not null default 'neutral',
  created_at bigint not null,
  primary key (user_id, id)
);

create index if not exists idx_journal_notes_user_created
  on public.journal_notes (user_id, created_at desc);

alter table public.journal_notes enable row level security;

drop policy if exists "Users can manage own journal notes" on public.journal_notes;
create policy "Users can manage own journal notes"
  on public.journal_notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 9. Paper Trading Accounts (1:1 per user: balance, positions, orders, history)
-- ============================================================================
create table if not exists public.paper_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cash_balance double precision not null default 100000,
  positions jsonb not null default '[]'::jsonb,
  orders jsonb not null default '[]'::jsonb,
  closed_trades jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_paper_accounts_updated_at on public.paper_accounts;
create trigger trg_paper_accounts_updated_at
  before update on public.paper_accounts
  for each row execute function public.set_updated_at();

alter table public.paper_accounts enable row level security;

drop policy if exists "Users can manage own paper account" on public.paper_accounts;
create policy "Users can manage own paper account"
  on public.paper_accounts for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 10. Auto-provision Profile on New User Sign Up
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  derived_name text;
begin
  derived_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, ''), '@', 1),
    'Trader'
  );

  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    derived_name,
    coalesce(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case
          when public.profiles.full_name = '' then excluded.full_name
          else public.profiles.full_name
        end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
