import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export function getSupabaseServerConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    '';
  return { url, publishableKey };
}

class ServerNoopWebSocket {}

const serverRealtimeTransport =
  typeof WebSocket !== 'undefined'
    ? WebSocket
    : (ServerNoopWebSocket as unknown as typeof WebSocket);

export function createServerSupabaseClient(): SupabaseClient | null {
  const { url, publishableKey } = getSupabaseServerConfig();
  if (!url || !publishableKey) return null;

  const cookieStore = cookies();

  return createServerClient(url, publishableKey, {
    realtime: {
      transport: serverRealtimeTransport,
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component where mutating cookies is not allowed.
          // Session cookies are still refreshed by middleware.ts.
        }
      },
    },
  });
}
