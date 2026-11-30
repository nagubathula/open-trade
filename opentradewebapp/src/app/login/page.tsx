'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { usePwa } from '@/lib/pwa';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Cloud,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';

type LoginTab = 'signin' | 'signup' | 'magic_link' | 'forgot_password';

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const configured = isSupabaseConfigured();
  const { canInstall, triggerInstall } = usePwa();

  const nextPath = useMemo(() => {
    const raw = searchParams.get('next');
    if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/login')) {
      return raw;
    }
    return '/';
  }, [searchParams]);

  const initialAuthError =
    searchParams.get('auth_error') === 'callback_failed'
      ? 'Authentication link expired or failed. Please try signing in again.'
      : null;

  const [tab, setTab] = useState<LoginTab>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);
  const [error, setError] = useState<string | null>(initialAuthError);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const switchTab = (nextTab: LoginTab) => {
    setTab(nextTab);
    setError(null);
    setInfoMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const supabase = createClient();
    if (!supabase) {
      setError('Supabase credentials are not configured in .env.');
      return;
    }

    if (tab === 'signup') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';

      if (tab === 'signin') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) {
          setError(signInErr.message);
          return;
        }
        router.replace(nextPath);
        router.refresh();
      } else if (tab === 'signup') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim() || email.trim().split('@')[0],
            },
            ...(origin
              ? { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}` }
              : {}),
          },
        });

        if (signUpErr) {
          setError(signUpErr.message);
          return;
        }

        if (data.user && !data.session) {
          setInfoMessage(
            'Account created! Check your email inbox to confirm your address, then sign in.'
          );
          return;
        }

        router.replace(nextPath);
        router.refresh();
      } else if (tab === 'magic_link') {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            ...(origin
              ? { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}` }
              : {}),
          },
        });
        if (otpErr) {
          setError(otpErr.message);
          return;
        }
        setInfoMessage('Magic sign-in link sent! Check your email inbox to open OpenTrade.');
      } else if (tab === 'forgot_password') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${origin}/auth/callback?next=/reset-password`,
        });
        if (resetErr) {
          setError(resetErr.message);
          return;
        }
        setInfoMessage('Password reset link sent! Check your email to set a new password.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setError(null);
    setInfoMessage(null);
    const supabase = createClient();
    if (!supabase) {
      setError('Supabase credentials are not configured.');
      return;
    }
    setOauthLoading(provider);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (oauthErr) {
        setError(oauthErr.message);
      }
    } finally {
      setOauthLoading(null);
    }
  };

  return (
    <div className="pwa-safe-shell relative flex h-[100dvh] w-screen items-center justify-center overflow-y-auto bg-[#131722] px-4 py-8 text-[#D1D4DC]">
      {/* Subtle trading grid background */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #2962FF 1px, transparent 1px), linear-gradient(to bottom, #2962FF 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />
      <div className="pointer-events-none fixed left-1/2 top-0 h-[360px] w-[680px] -translate-x-1/2 rounded-full bg-[#2962FF]/10 blur-[120px]" />

      <div className="relative z-10 my-auto grid w-full max-w-[920px] grid-cols-1 overflow-hidden rounded-2xl border border-[#2A2E39] bg-[#1E222D]/95 shadow-[0_24px_80px_rgba(0,0,0,0.65)] md:grid-cols-12">
        {/* Left Brand Showcase Panel */}
        <div className="hidden flex-col justify-between border-r border-[#2A2E39] bg-[#161A25] p-8 md:col-span-5 md:flex">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2962FF] text-sm font-extrabold text-white shadow-md shadow-[#2962FF]/25">
                OT
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-base font-bold tracking-tight text-white">
                  <span>OpenTrade</span>
                  <span className="rounded bg-[#2962FF]/20 px-1.5 py-0.5 text-[9.5px] font-bold text-[#5B8DEF]">
                    OPEN SOURCE
                  </span>
                </div>
                <div className="text-[11px] text-[#787B86]">Supercharts & Market Analysis</div>
              </div>
            </div>

            <h1 className="mt-8 text-2xl font-bold leading-snug tracking-tight text-white">
              Sign in to access your trading workspace.
            </h1>
            <p className="mt-2.5 text-xs leading-relaxed text-[#9598A1]">
              OpenTrade is open source and requires an authenticated account so your multi-chart
              layouts, drawings, Pine scripts, and paper portfolio stay privately synced in the
              cloud.
            </p>

            <div className="mt-7 space-y-3.5">
              {[
                {
                  icon: BarChart3,
                  title: 'Multi-Chart Supercharts (Up to 16 Panes)',
                  desc: '21 chart styles, live feeds, Options Chain & On-Chart OI Profile.',
                },
                {
                  icon: Activity,
                  title: 'Pine Script v5/v6 & Strategy Backtester',
                  desc: 'Write, save, and run custom indicators synced to your account.',
                },
                {
                  icon: Layers,
                  title: 'Drawings, Watchlists & Paper Trading',
                  desc: 'Every trendline, price alert, journal note, and position persisted.',
                },
                {
                  icon: Cloud,
                  title: 'Private Cloud Database with RLS',
                  desc: 'Row-level security keeps your workspace isolated to your login.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#2962FF]/15 text-[#5B8DEF]">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#E2E5EC]">{feat.title}</div>
                      <div className="text-[11px] text-[#787B86]">{feat.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between gap-2 border-t border-[#2A2E39] pt-4 text-[11px] text-[#787B86]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#089981]" />
              <span>Authenticated access enforced via Supabase Auth</span>
            </div>
            {canInstall && (
              <button
                type="button"
                onClick={() => triggerInstall()}
                className="flex shrink-0 items-center gap-1 rounded-md border border-[#2962FF]/40 bg-[#2962FF]/15 px-2.5 py-1 text-[11px] font-semibold text-[#5B8DEF] transition-colors hover:bg-[#2962FF]/25"
              >
                <Download className="h-3 w-3" />
                Install App
              </button>
            )}
          </div>
        </div>

        {/* Right Auth Form Panel */}
        <div className="flex flex-col justify-center p-6 sm:p-8 md:col-span-7">
          {/* Mobile / Tablet Brand Header */}
          <div className="mb-5 flex items-center justify-between gap-2.5 md:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2962FF] text-xs font-extrabold text-white">
                OT
              </div>
              <div>
                <div className="text-sm font-bold text-white">OpenTrade</div>
                <div className="text-[11px] text-[#787B86]">Sign in required to enter platform</div>
              </div>
            </div>
            {canInstall && (
              <button
                type="button"
                onClick={() => triggerInstall()}
                className="flex items-center gap-1.5 rounded-lg border border-[#2962FF]/40 bg-[#2962FF]/15 px-3 py-1.5 text-xs font-semibold text-[#5B8DEF] transition-colors hover:bg-[#2962FF]/25"
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </button>
            )}
          </div>

          <div className="mb-5">
            <h2 className="text-lg font-bold text-white">
              {tab === 'signin'
                ? 'Welcome back'
                : tab === 'signup'
                ? 'Create your account'
                : tab === 'magic_link'
                ? 'Sign in with Magic Link'
                : 'Reset your password'}
            </h2>
            <p className="mt-0.5 text-xs text-[#787B86]">
              {tab === 'signin'
                ? 'Enter your credentials to unlock OpenTrade Supercharts.'
                : tab === 'signup'
                ? 'Get instant access with automatic Supabase cloud sync.'
                : tab === 'magic_link'
                ? 'We will email you a one-click sign-in link.'
                : 'Enter your account email to receive a password reset link.'}
            </p>
          </div>

          {(tab === 'signin' || tab === 'signup') && (
            <div className="mb-5 grid grid-cols-2 rounded-lg border border-[#2A2E39] bg-[#131722] p-1">
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'signin'
                    ? 'bg-[#2962FF] text-white shadow-sm'
                    : 'text-[#787B86] hover:text-[#D1D4DC]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchTab('signup')}
                className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                  tab === 'signup'
                    ? 'bg-[#2962FF] text-white shadow-sm'
                    : 'text-[#787B86] hover:text-[#D1D4DC]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {!configured && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Supabase credentials are missing. Configure{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>.
              </span>
            </div>
          )}

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-[#F23645]/40 bg-[#F23645]/10 px-3 py-2 text-xs text-[#F23645]">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div className="mb-4 flex items-start gap-2 rounded-md border border-[#089981]/40 bg-[#089981]/10 px-3 py-2 text-xs text-[#26A69A]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{infoMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'signup' && (
              <div>
                <label className="mb-1 block text-[11.5px] font-medium text-[#9598A1]">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#787B86]" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Trader"
                    autoComplete="name"
                    className="w-full rounded-md border border-[#2A2E39] bg-[#131722] py-2.5 pl-9 pr-3 text-xs text-[#D1D4DC] outline-none transition-colors focus:border-[#2962FF]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-[#9598A1]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#787B86]" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-md border border-[#2A2E39] bg-[#131722] py-2.5 pl-9 pr-3 text-xs text-[#D1D4DC] outline-none transition-colors focus:border-[#2962FF]"
                />
              </div>
            </div>

            {(tab === 'signin' || tab === 'signup') && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11.5px] font-medium text-[#9598A1]">Password</label>
                  {tab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchTab('forgot_password')}
                      className="text-[11px] font-medium text-[#5B8DEF] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#787B86]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder={tab === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                    autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                    className="w-full rounded-md border border-[#2A2E39] bg-[#131722] py-2.5 pl-9 pr-10 text-xs text-[#D1D4DC] outline-none transition-colors focus:border-[#2962FF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#787B86] hover:text-[#D1D4DC]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {tab === 'signup' && (
              <div>
                <label className="mb-1 block text-[11.5px] font-medium text-[#9598A1]">
                  Confirm Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#787B86]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    className="w-full rounded-md border border-[#2A2E39] bg-[#131722] py-2.5 pl-9 pr-3 text-xs text-[#D1D4DC] outline-none transition-colors focus:border-[#2962FF]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !configured}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-md bg-[#2962FF] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E53E5] disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {tab === 'signin'
                ? 'Sign In to OpenTrade'
                : tab === 'signup'
                ? 'Create Account & Enter'
                : tab === 'magic_link'
                ? 'Send Magic Link'
                : 'Send Reset Link'}
            </button>
          </form>

          {tab === 'signin' || tab === 'signup' ? (
            <>
              <div className="my-5 flex items-center gap-2 text-[10.5px] uppercase tracking-wider text-[#787B86]">
                <div className="h-px flex-1 bg-[#2A2E39]" />
                <span>or continue with</span>
                <div className="h-px flex-1 bg-[#2A2E39]" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!configured || Boolean(oauthLoading)}
                  onClick={() => handleOAuth('google')}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-[#2A2E39] bg-[#131722] px-2.5 py-2 text-xs font-medium text-[#D1D4DC] transition-colors hover:border-[#3A4050] hover:bg-[#2A2E39]/60 disabled:opacity-50"
                >
                  {oauthLoading === 'google' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span className="font-bold text-[#5B8DEF]">G</span>
                  )}
                  Google
                </button>
                <button
                  type="button"
                  disabled={!configured || Boolean(oauthLoading)}
                  onClick={() => handleOAuth('github')}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-[#2A2E39] bg-[#131722] px-2.5 py-2 text-xs font-medium text-[#D1D4DC] transition-colors hover:border-[#3A4050] hover:bg-[#2A2E39]/60 disabled:opacity-50"
                >
                  {oauthLoading === 'github' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span className="font-mono font-bold">&lt;/&gt;</span>
                  )}
                  GitHub
                </button>
                <button
                  type="button"
                  disabled={!configured}
                  onClick={() => switchTab('magic_link')}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-[#2A2E39] bg-[#131722] px-2.5 py-2 text-xs font-medium text-[#D1D4DC] transition-colors hover:border-[#3A4050] hover:bg-[#2A2E39]/60 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  Magic
                </button>
              </div>
            </>
          ) : (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className="text-xs font-medium text-[#5B8DEF] hover:underline"
              >
                Back to Email &amp; Password Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="pwa-safe-shell flex h-[100dvh] w-screen items-center justify-center bg-[#131722] text-xs text-[#787B86]">
          Loading sign in...
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
