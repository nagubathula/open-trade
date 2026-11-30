import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

class EdgeNoopWebSocket {}

const realtimeTransport =
  typeof WebSocket !== 'undefined'
    ? WebSocket
    : (EdgeNoopWebSocket as unknown as typeof WebSocket);

const PUBLIC_PATHS = ['/login', '/auth/callback', '/reset-password', '/offline', '/manifest.webmanifest', '/sw.js'];

const MARKET_API_PREFIXES = [
  '/api/klines',
  '/api/quotes',
  '/api/options',
  '/api/screener',
  '/api/search',
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function isMarketApiPath(pathname: string): boolean {
  return MARKET_API_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    '';

  const { pathname, search } = request.nextUrl;

  if (!url || !publishableKey) {
    if (!isPublicPath(pathname)) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          { ok: false, error: 'Authentication required (Supabase not configured)' },
          { status: 401 }
        );
      }
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      return NextResponse.redirect(loginUrl);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(url, publishableKey, {
    realtime: {
      transport: realtimeTransport,
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // High-frequency market data APIs: verify session cookie locally without adding auth HTTP round-trips per tick
  if (isMarketApiPath(pathname)) {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      return NextResponse.json(
        { ok: false, error: 'Authentication required to access market data APIs.' },
        { status: 401 }
      );
    }
    return supabaseResponse;
  }

  // All pages & user APIs: full server-verified auth check + token refresh
  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    user = null;
  }

  // Unauthenticated access to protected routes -> block APIs with 401, redirect pages to /login
  if (!user && !isPublicPath(pathname)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized. Please sign in to OpenTrade.' },
        { status: 401 }
      );
    }

    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', `${pathname}${search}`);
    } else {
      loginUrl.search = '';
    }
    return NextResponse.redirect(loginUrl);
  }

  // Already signed in -> keep /login clean by redirecting straight into the platform
  if (user && pathname === '/login') {
    const rawNext = request.nextUrl.searchParams.get('next');
    const safeNext =
      rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/login')
        ? rawNext
        : '/';
    const targetUrl = new URL(safeNext, request.url);
    return NextResponse.redirect(targetUrl);
  }

  return supabaseResponse;
}
