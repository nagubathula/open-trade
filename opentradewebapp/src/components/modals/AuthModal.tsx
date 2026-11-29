'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useTrading } from '@/lib/store';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
  X,
} from 'lucide-react';

export function AuthModal() {
  const {
    configured,
    authModalOpen,
    authModalTab,
    closeAuthModal,
    setAuthModalTab,
    signInWithPassword,
    signUpWithPassword,
    signInWithMagicLink,
    signInWithOAuth,
    resetPasswordForEmail,
  } = useAuth();
  const { pushToast } = useTrading();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setInfoMessage(null);
  }, [authModalTab, authModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!configured) {
      setError('Supabase credentials are not configured in .env.');
      return;
    }

    if (authModalTab === 'signup') {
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
      if (authModalTab === 'signin') {
        const res = await signInWithPassword(email, password);
        if (!res.ok) {
          setError(res.error ?? 'Failed to sign in.');
        } else {
          pushToast('Welcome back', `Signed in as ${email.trim()}`, 'success');
        }
      } else if (authModalTab === 'signup') {
        const res = await signUpWithPassword(email, password, fullName);
        if (!res.ok) {
          setError(res.error ?? 'Failed to create account.');
        } else if (res.needsEmailConfirmation) {
          setInfoMessage(
            res.message ?? 'Check your email inbox to confirm your account, then sign in.'
          );
        } else {
          pushToast('Account Created', 'Your workspace is now syncing to the cloud.', 'success');
        }
      } else if (authModalTab === 'magic_link') {
        const res = await signInWithMagicLink(email);
        if (!res.ok) {
          setError(res.error ?? 'Failed to send magic link.');
        } else {
          setInfoMessage(res.message ?? 'Magic sign-in link sent! Check your email.');
        }
      } else if (authModalTab === 'forgot_password') {
        const res = await resetPasswordForEmail(email);
        if (!res.ok) {
          setError(res.error ?? 'Failed to send password reset email.');
        } else {
          setInfoMessage(res.message ?? 'Password reset link sent! Check your email.');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setError(null);
    setInfoMessage(null);
    setOauthLoading(provider);
    try {
      const res = await signInWithOAuth(provider);
      if (!res.ok) {
        setError(res.error ?? `Unable to sign in with ${provider}.`);
      }
    } finally {
      setOauthLoading(null);
    }
  };

  return (
    <div
      onClick={closeAuthModal}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover w-full max-w-[420px] overflow-hidden rounded-xl text-xs"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-tv-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-tv-blue text-xs font-extrabold text-white shadow-sm">
              OT
            </div>
            <div>
              <div className="text-sm font-bold text-tv-text">
                {authModalTab === 'signin'
                  ? 'Sign in to OpenTrade'
                  : authModalTab === 'signup'
                  ? 'Create OpenTrade Account'
                  : authModalTab === 'magic_link'
                  ? 'Passwordless Magic Link'
                  : 'Reset Your Password'}
              </div>
              <div className="text-[11px] text-tv-muted">
                Sync watchlists, drawings, alerts, Pine scripts & paper trades
              </div>
            </div>
          </div>
          <button
            onClick={closeAuthModal}
            className="rounded p-1 text-tv-muted transition-colors hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        {(authModalTab === 'signin' || authModalTab === 'signup') && (
          <div className="grid grid-cols-2 border-b border-tv-border bg-tv-surface2/40 p-1">
            <button
              type="button"
              onClick={() => setAuthModalTab('signin')}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                authModalTab === 'signin'
                  ? 'bg-tv-surface text-tv-text shadow-sm'
                  : 'text-tv-muted hover:text-tv-text'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setAuthModalTab('signup')}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                authModalTab === 'signup'
                  ? 'bg-tv-surface text-tv-text shadow-sm'
                  : 'text-tv-muted hover:text-tv-text'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        <div className="p-5">
          {!configured && (
            <div className="mb-3.5 flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Supabase environment variables are missing. Add{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
                <code className="font-mono">.env</code> and restart Next.js.
              </span>
            </div>
          )}

          {error && (
            <div className="mb-3.5 flex items-start gap-2 rounded-md border border-tv-red/35 bg-tv-red/10 px-3 py-2 text-[11.5px] text-tv-red">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div className="mb-3.5 flex items-start gap-2 rounded-md border border-tv-green/35 bg-tv-green/10 px-3 py-2 text-[11.5px] text-tv-green">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{infoMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {authModalTab === 'signup' && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Trader"
                    autoComplete="name"
                    className="w-full rounded-md border border-tv-border bg-tv-bg py-2 pl-8 pr-3 text-xs text-tv-text outline-none transition-colors focus:border-tv-blue"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-md border border-tv-border bg-tv-bg py-2 pl-8 pr-3 text-xs text-tv-text outline-none transition-colors focus:border-tv-blue"
                />
              </div>
            </div>

            {(authModalTab === 'signin' || authModalTab === 'signup') && (
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-medium text-tv-muted">Password</label>
                  {authModalTab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => setAuthModalTab('forgot_password')}
                      className="text-[11px] text-tv-blue hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder={authModalTab === 'signup' ? 'At least 6 characters' : '••••••••'}
                    autoComplete={authModalTab === 'signin' ? 'current-password' : 'new-password'}
                    className="w-full rounded-md border border-tv-border bg-tv-bg py-2 pl-8 pr-9 text-xs text-tv-text outline-none transition-colors focus:border-tv-blue"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tv-muted hover:text-tv-text"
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

            {authModalTab === 'signup' && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                  Confirm Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-tv-muted" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full rounded-md border border-tv-border bg-tv-bg py-2 pl-8 pr-3 text-xs text-tv-text outline-none transition-colors focus:border-tv-blue"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !configured}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-md bg-tv-blue px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-tv-blueHover disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {authModalTab === 'signin'
                ? 'Sign In'
                : authModalTab === 'signup'
                ? 'Create Free Account'
                : authModalTab === 'magic_link'
                ? 'Send Magic Link'
                : 'Send Reset Link'}
            </button>
          </form>

          {/* Secondary Auth Options */}
          {(authModalTab === 'signin' || authModalTab === 'signup') ? (
            <>
              <div className="my-4 flex items-center gap-2 text-[10.5px] uppercase tracking-wider text-tv-muted">
                <div className="h-px flex-1 bg-tv-border" />
                <span>or continue with</span>
                <div className="h-px flex-1 bg-tv-border" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!configured || Boolean(oauthLoading)}
                  onClick={() => handleOAuth('google')}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-tv-border bg-tv-surface2/60 px-2.5 py-2 text-[11.5px] font-medium text-tv-text transition-colors hover:bg-tv-hover disabled:opacity-50"
                >
                  {oauthLoading === 'google' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span className="font-bold text-tv-blue">G</span>
                  )}
                  Google
                </button>
                <button
                  type="button"
                  disabled={!configured || Boolean(oauthLoading)}
                  onClick={() => handleOAuth('github')}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-tv-border bg-tv-surface2/60 px-2.5 py-2 text-[11.5px] font-medium text-tv-text transition-colors hover:bg-tv-hover disabled:opacity-50"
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
                  onClick={() => setAuthModalTab('magic_link')}
                  className="flex items-center justify-center gap-1 rounded-md border border-tv-border bg-tv-surface2/60 px-2.5 py-2 text-[11.5px] font-medium text-tv-text transition-colors hover:bg-tv-hover disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  Magic
                </button>
              </div>
            </>
          ) : (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setAuthModalTab('signin')}
                className="text-xs font-medium text-tv-blue hover:underline"
              >
                Back to Email & Password Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
