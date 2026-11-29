import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type {
  WorkspaceCloudPayload,
  WorkspaceGetResponse,
  WorkspacePutResponse,
} from '@/types/database';
import type { DrawingObject, JournalNote, PriceAlert, SavedLayout, SavedPineScript } from '@/types/trading';

export const dynamic = 'force-dynamic';

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205' || err.code === 'PGRST204') return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

async function syncUserCollection<T extends { id: string }>(
  supabase: SupabaseClient,
  table: string,
  userId: string,
  rows: Record<string, unknown>[],
  items: T[]
): Promise<{ code?: string; message?: string } | null> {
  const { data: existing, error: selectErr } = await supabase
    .from(table)
    .select('id')
    .eq('user_id', userId);

  if (selectErr) return selectErr;

  if (rows.length > 0) {
    const { error: upsertErr } = await supabase
      .from(table)
      .upsert(rows, { onConflict: 'user_id,id' });
    if (upsertErr) return upsertErr;
  }

  const incomingIds = new Set(items.map((item) => item.id));
  const staleIds = (existing ?? [])
    .map((r: { id: string }) => r.id)
    .filter((id: string) => !incomingIds.has(id));

  if (staleIds.length > 0) {
    const { error: deleteErr } = await supabase
      .from(table)
      .delete()
      .eq('user_id', userId)
      .in('id', staleIds);
    if (deleteErr) return deleteErr;
  }

  return null;
}

export async function GET() {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json<WorkspaceGetResponse>(
      { ok: false, schemaReady: false, hasCloudData: false, error: 'Supabase is not configured' },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json<WorkspaceGetResponse>(
      { ok: false, schemaReady: true, hasCloudData: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const [
    wsRes,
    layoutsRes,
    drawingsRes,
    alertsRes,
    scriptsRes,
    notesRes,
    paperRes,
  ] = await Promise.all([
    supabase.from('user_workspaces').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('saved_layouts')
      .select('*')
      .eq('user_id', user.id)
      .order('saved_at', { ascending: false }),
    supabase
      .from('chart_drawings')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('price_alerts')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('pine_scripts')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false }),
    supabase
      .from('journal_notes')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase.from('paper_accounts').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  const errors = [
    wsRes.error,
    layoutsRes.error,
    drawingsRes.error,
    alertsRes.error,
    scriptsRes.error,
    notesRes.error,
    paperRes.error,
  ].filter(Boolean);

  if (errors.some((err) => isMissingSchemaError(err))) {
    return NextResponse.json<WorkspaceGetResponse>({
      ok: false,
      schemaReady: false,
      hasCloudData: false,
      error: 'Database schema not initialized. Run opentradewebapp/supabase/schema.sql in Supabase SQL Editor.',
    });
  }

  if (errors.length > 0) {
    return NextResponse.json<WorkspaceGetResponse>(
      {
        ok: false,
        schemaReady: true,
        hasCloudData: false,
        error: errors[0]?.message ?? 'Failed to load workspace',
      },
      { status: 500 }
    );
  }

  const ws = wsRes.data;
  const paper = paperRes.data;

  const hasCloudData = Boolean(
    ws ||
      paper ||
      (layoutsRes.data && layoutsRes.data.length > 0) ||
      (drawingsRes.data && drawingsRes.data.length > 0) ||
      (alertsRes.data && alertsRes.data.length > 0) ||
      (scriptsRes.data && scriptsRes.data.length > 0) ||
      (notesRes.data && notesRes.data.length > 0)
  );

  if (!hasCloudData) {
    return NextResponse.json<WorkspaceGetResponse>({
      ok: true,
      schemaReady: true,
      hasCloudData: false,
      updatedAt: null,
    });
  }

  const savedLayouts: SavedLayout[] = (layoutsRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    layoutMode: row.layout_mode,
    panes: Array.isArray(row.panes) ? row.panes : [],
    indicators: Array.isArray(row.indicators) ? row.indicators : [],
    savedAt: Number(row.saved_at) || Date.now(),
  }));

  const drawings: DrawingObject[] = (drawingsRes.data ?? [])
    .map((row) => row.data as DrawingObject)
    .filter((d): d is DrawingObject => Boolean(d && d.id));

  const alerts: PriceAlert[] = (alertsRes.data ?? []).map((row) => ({
    id: row.id,
    symbol: row.symbol,
    condition: row.condition,
    price: Number(row.price),
    name: row.name,
    message: row.message ?? '',
    webhookUrl: row.webhook_url ?? undefined,
    playSound: row.play_sound ?? true,
    active: Boolean(row.active),
    triggered: Boolean(row.triggered),
    triggeredAt: row.triggered_at ? Number(row.triggered_at) : undefined,
    createdAt: Number(row.created_at) || Date.now(),
  }));

  const savedScripts: SavedPineScript[] = (scriptsRes.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    kind: row.kind === 'strategy' ? 'strategy' : 'indicator',
    overlay: Boolean(row.overlay),
    version: row.version === 5 ? 5 : 6,
    updatedAt: Number(row.updated_at) || Date.now(),
  }));

  const journalNotes: JournalNote[] = (notesRes.data ?? []).map((row) => ({
    id: row.id,
    symbol: row.symbol,
    timeframe: row.timeframe,
    price: Number(row.price),
    title: row.title,
    body: row.body ?? '',
    bias: row.bias === 'bullish' || row.bias === 'bearish' ? row.bias : 'neutral',
    createdAt: Number(row.created_at) || Date.now(),
  }));

  const workspace: Partial<WorkspaceCloudPayload> = {
    ...(ws
      ? {
          theme: ws.theme === 'light' ? 'light' : 'dark',
          timezone: typeof ws.timezone === 'string' ? ws.timezone : 'local',
          layoutMode: typeof ws.layout_mode === 'string' ? ws.layout_mode : '1',
          activeLayoutName:
            typeof ws.active_layout_name === 'string' ? ws.active_layout_name : 'OpenTrade',
          panes: Array.isArray(ws.panes) && ws.panes.length > 0 ? ws.panes : undefined,
          watchlist:
            Array.isArray(ws.watchlist) && ws.watchlist.length > 0 ? ws.watchlist : undefined,
          watchlistFlags:
            ws.watchlist_flags && typeof ws.watchlist_flags === 'object'
              ? ws.watchlist_flags
              : undefined,
          indicators: Array.isArray(ws.indicators) ? ws.indicators : undefined,
          settings: ws.settings && typeof ws.settings === 'object' ? ws.settings : undefined,
          syncPrefs: ws.sync_prefs && typeof ws.sync_prefs === 'object' ? ws.sync_prefs : undefined,
          oiProfile: ws.oi_profile && typeof ws.oi_profile === 'object' ? ws.oi_profile : undefined,
          favoriteTimeframes: Array.isArray(ws.favorite_timeframes)
            ? ws.favorite_timeframes
            : undefined,
          customTimeframes: Array.isArray(ws.custom_timeframes)
            ? ws.custom_timeframes
            : undefined,
          favoriteTimezones: Array.isArray(ws.favorite_timezones)
            ? ws.favorite_timezones
            : undefined,
          favoriteTools: Array.isArray(ws.favorite_tools) ? ws.favorite_tools : undefined,
          favoriteChartTypes:
            Array.isArray(ws.favorite_chart_types) && ws.favorite_chart_types.length > 0
              ? ws.favorite_chart_types
              : undefined,
          favoriteIndicators: Array.isArray(ws.favorite_indicators)
            ? ws.favorite_indicators
            : undefined,
          finnhubApiKey: typeof ws.finnhub_api_key === 'string' ? ws.finnhub_api_key : '',
        }
      : {}),
    savedLayouts,
    drawings,
    alerts,
    savedScripts,
    journalNotes,
    ...(paper
      ? {
          cashBalance:
            typeof paper.cash_balance === 'number' ? paper.cash_balance : 100000,
          positions: Array.isArray(paper.positions) ? paper.positions : [],
          orders: Array.isArray(paper.orders) ? paper.orders : [],
          closedTrades: Array.isArray(paper.closed_trades) ? paper.closed_trades : [],
        }
      : {}),
  };

  return NextResponse.json<WorkspaceGetResponse>({
    ok: true,
    schemaReady: true,
    hasCloudData: true,
    workspace,
    updatedAt: ws?.updated_at ?? paper?.updated_at ?? null,
  });
}

export async function PUT(request: Request) {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json<WorkspacePutResponse>(
      { ok: false, schemaReady: false, error: 'Supabase is not configured' },
      { status: 503 }
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json<WorkspacePutResponse>(
      { ok: false, schemaReady: true, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  let body: WorkspaceCloudPayload;
  try {
    body = (await request.json()) as WorkspaceCloudPayload;
  } catch {
    return NextResponse.json<WorkspacePutResponse>(
      { ok: false, schemaReady: true, error: 'Invalid JSON payload' },
      { status: 400 }
    );
  }

  const workspaceRow = {
    user_id: user.id,
    theme: body.theme === 'light' ? 'light' : 'dark',
    timezone: body.timezone || 'local',
    layout_mode: body.layoutMode || '1',
    active_layout_name: body.activeLayoutName || 'OpenTrade',
    panes: Array.isArray(body.panes) ? body.panes : [],
    watchlist: Array.isArray(body.watchlist) ? body.watchlist : [],
    watchlist_flags: body.watchlistFlags ?? {},
    indicators: Array.isArray(body.indicators) ? body.indicators : [],
    settings: body.settings ?? {},
    sync_prefs: body.syncPrefs ?? {},
    oi_profile: body.oiProfile ?? {},
    favorite_timeframes: Array.isArray(body.favoriteTimeframes) ? body.favoriteTimeframes : [],
    custom_timeframes: Array.isArray(body.customTimeframes) ? body.customTimeframes : [],
    favorite_timezones: Array.isArray(body.favoriteTimezones) ? body.favoriteTimezones : [],
    favorite_tools: Array.isArray(body.favoriteTools) ? body.favoriteTools : [],
    favorite_chart_types: Array.isArray(body.favoriteChartTypes) ? body.favoriteChartTypes : [],
    favorite_indicators: Array.isArray(body.favoriteIndicators) ? body.favoriteIndicators : [],
    finnhub_api_key: typeof body.finnhubApiKey === 'string' ? body.finnhubApiKey : '',
  };

  const paperRow = {
    user_id: user.id,
    cash_balance: typeof body.cashBalance === 'number' ? body.cashBalance : 100000,
    positions: Array.isArray(body.positions) ? body.positions : [],
    orders: Array.isArray(body.orders) ? body.orders : [],
    closed_trades: Array.isArray(body.closedTrades) ? body.closedTrades : [],
  };

  const layouts = Array.isArray(body.savedLayouts) ? body.savedLayouts : [];
  const layoutRows = layouts.map((l) => ({
    user_id: user.id,
    id: l.id,
    name: l.name,
    layout_mode: l.layoutMode,
    panes: l.panes ?? [],
    indicators: l.indicators ?? [],
    saved_at: l.savedAt ?? Date.now(),
  }));

  const drawings = Array.isArray(body.drawings) ? body.drawings : [];
  const drawingRows = drawings.map((d) => ({
    user_id: user.id,
    id: d.id,
    symbol: d.symbol,
    pane_id: d.paneId ?? null,
    type: d.type,
    data: d,
    created_at: d.createdAt ?? Date.now(),
  }));

  const alerts = Array.isArray(body.alerts) ? body.alerts : [];
  const alertRows = alerts.map((a) => ({
    user_id: user.id,
    id: a.id,
    symbol: a.symbol,
    condition: a.condition,
    price: a.price,
    name: a.name,
    message: a.message ?? '',
    webhook_url: a.webhookUrl ?? null,
    play_sound: a.playSound ?? true,
    active: Boolean(a.active),
    triggered: Boolean(a.triggered),
    triggered_at: a.triggeredAt ?? null,
    created_at: a.createdAt ?? Date.now(),
  }));

  const scripts = Array.isArray(body.savedScripts) ? body.savedScripts : [];
  const scriptRows = scripts.map((s) => ({
    user_id: user.id,
    id: s.id,
    name: s.name,
    code: s.code,
    kind: s.kind === 'strategy' ? 'strategy' : 'indicator',
    overlay: Boolean(s.overlay),
    version: s.version === 5 ? 5 : 6,
    updated_at: s.updatedAt ?? Date.now(),
  }));

  const notes = Array.isArray(body.journalNotes) ? body.journalNotes : [];
  const noteRows = notes.map((n) => ({
    user_id: user.id,
    id: n.id,
    symbol: n.symbol,
    timeframe: n.timeframe,
    price: n.price,
    title: n.title,
    body: n.body ?? '',
    bias: n.bias ?? 'neutral',
    created_at: n.createdAt ?? Date.now(),
  }));

  const [wsErr, paperErr, layoutsErr, drawingsErr, alertsErr, scriptsErr, notesErr] =
    await Promise.all([
      supabase
        .from('user_workspaces')
        .upsert(workspaceRow, { onConflict: 'user_id' })
        .then((r) => r.error),
      supabase
        .from('paper_accounts')
        .upsert(paperRow, { onConflict: 'user_id' })
        .then((r) => r.error),
      syncUserCollection(supabase, 'saved_layouts', user.id, layoutRows, layouts),
      syncUserCollection(supabase, 'chart_drawings', user.id, drawingRows, drawings),
      syncUserCollection(supabase, 'price_alerts', user.id, alertRows, alerts),
      syncUserCollection(supabase, 'pine_scripts', user.id, scriptRows, scripts),
      syncUserCollection(supabase, 'journal_notes', user.id, noteRows, notes),
    ]);

  const allErrors = [
    wsErr,
    paperErr,
    layoutsErr,
    drawingsErr,
    alertsErr,
    scriptsErr,
    notesErr,
  ].filter(Boolean);

  if (allErrors.some((e) => isMissingSchemaError(e))) {
    return NextResponse.json<WorkspacePutResponse>({
      ok: false,
      schemaReady: false,
      error: 'Database schema not initialized. Run opentradewebapp/supabase/schema.sql in Supabase SQL Editor.',
    });
  }

  if (allErrors.length > 0) {
    return NextResponse.json<WorkspacePutResponse>(
      {
        ok: false,
        schemaReady: true,
        error: allErrors[0]?.message ?? 'Failed to save workspace',
      },
      { status: 500 }
    );
  }

  return NextResponse.json<WorkspacePutResponse>({
    ok: true,
    schemaReady: true,
    syncedAt: Date.now(),
  });
}
