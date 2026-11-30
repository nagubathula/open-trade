import dynamic from 'next/dynamic';
import { redirect } from 'next/navigation';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const OpenTradeApp = dynamic(
  () => import('@/components/OpenTradeApp').then((mod) => mod.OpenTradeApp),
  {
    ssr: false,
    loading: () => (
      <div className="pwa-safe-shell flex h-[100dvh] w-screen flex-col items-center justify-center gap-3 bg-[#131722] text-[#D1D4DC]">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 animate-pulse rounded-full bg-[#2962FF]" />
          <span className="text-lg font-bold tracking-tight">OpenTrade</span>
        </div>
        <span className="text-xs text-[#787B86]">Loading Supercharts workspace...</span>
      </div>
    ),
  }
);

export default async function HomePage() {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    redirect('/login');
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  return <OpenTradeApp />;
}
