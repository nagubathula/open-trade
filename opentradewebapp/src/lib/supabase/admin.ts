import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

class ServerNoopWebSocket {}

const serverRealtimeTransport =
  typeof WebSocket !== 'undefined'
    ? WebSocket
    : (ServerNoopWebSocket as unknown as typeof WebSocket);

/**
 * Server-only Supabase admin client using SUPABASE_SECRET.
 * Never import this file from client components.
 */
export function createAdminSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const secretKey =
    process.env.SUPABASE_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    '';

  if (!url || !secretKey) return null;

  return createClient(url, secretKey, {
    realtime: {
      transport: serverRealtimeTransport,
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
