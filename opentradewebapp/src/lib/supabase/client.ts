import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

let browserClient: SupabaseClient | null = null;

export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    '';
  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  const { url, publishableKey } = getSupabasePublicConfig();
  return Boolean(url && publishableKey);
}

class FallbackNoopWebSocket {}

export function createClient(): SupabaseClient | null {
  const { url, publishableKey } = getSupabasePublicConfig();
  if (!url || !publishableKey) return null;

  if (!browserClient) {
    browserClient = createBrowserClient(url, publishableKey, {
      realtime: {
        transport:
          typeof WebSocket !== 'undefined'
            ? WebSocket
            : (FallbackNoopWebSocket as unknown as typeof WebSocket),
      },
    });
  }
  return browserClient;
}
