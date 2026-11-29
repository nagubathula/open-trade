import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  const msg = (err.message ?? '').toLowerCase();
  return msg.includes('does not exist') || msg.includes('could not find the table');
}

export async function GET() {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase is not configured' }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json({
        ok: true,
        schemaReady: false,
        profile: {
          id: user.id,
          email: user.email ?? '',
          full_name:
            (user.user_metadata?.full_name as string) ||
            (user.user_metadata?.name as string) ||
            (user.email?.split('@')[0] ?? 'Trader'),
          username: null,
          avatar_url: (user.user_metadata?.avatar_url as string) || '',
          plan: 'pro_free',
          created_at: user.created_at,
        },
      });
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  if (!data) {
    const fallbackName =
      (user.user_metadata?.full_name as string) ||
      (user.user_metadata?.name as string) ||
      (user.email?.split('@')[0] ?? 'Trader');

    const { data: created, error: insertErr } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email: user.email ?? '',
          full_name: fallbackName,
          avatar_url: (user.user_metadata?.avatar_url as string) || '',
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();

    if (insertErr) {
      return NextResponse.json({
        ok: true,
        schemaReady: true,
        profile: {
          id: user.id,
          email: user.email ?? '',
          full_name: fallbackName,
          username: null,
          avatar_url: '',
          plan: 'pro_free',
          created_at: user.created_at,
        },
      });
    }

    return NextResponse.json({ ok: true, schemaReady: true, profile: created });
  }

  return NextResponse.json({ ok: true, schemaReady: true, profile: data });
}

export async function PATCH(request: Request) {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: 'Supabase is not configured' }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body: { full_name?: string; username?: string | null; avatar_url?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const fullName = typeof body.full_name === 'string' ? body.full_name.trim().slice(0, 80) : '';
  const rawUsername =
    typeof body.username === 'string' ? body.username.trim().toLowerCase() : null;
  const username = rawUsername
    ? rawUsername.replace(/[^a-z0-9_.-]/g, '').slice(0, 32) || null
    : null;
  const avatarUrl =
    typeof body.avatar_url === 'string' ? body.avatar_url.trim().slice(0, 300) : undefined;

  // Keep auth user metadata in sync as well
  await supabase.auth.updateUser({
    data: {
      full_name: fullName,
      ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}),
    },
  });

  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        email: user.email ?? '',
        full_name: fullName,
        username,
        ...(avatarUrl !== undefined ? { avatar_url: avatarUrl } : {}),
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { ok: false, error: 'That username is already taken. Please choose another.' },
        { status: 409 }
      );
    }
    if (isMissingSchemaError(error)) {
      return NextResponse.json(
        {
          ok: false,
          schemaReady: false,
          error: 'Database schema not initialized. Run opentradewebapp/supabase/schema.sql first.',
        },
        { status: 200 }
      );
    }
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, schemaReady: true, profile: data });
}
