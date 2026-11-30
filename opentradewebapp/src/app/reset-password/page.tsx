'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
      } else {
        setSuccess(true);
        setTimeout(() => {
          router.push('/');
        }, 1600);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pwa-safe-shell flex h-[100dvh] w-full items-center justify-center overflow-y-auto bg-tv-bg p-4 text-tv-text">
      <div className="tv-popover my-auto w-full max-w-md rounded-xl p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-tv-blue/15 text-tv-blue">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-tv-text">Set New Password</h1>
            <p className="text-xs text-tv-muted">Choose a strong password for your OpenTrade account</p>
          </div>
        </div>

        {success ? (
          <div className="rounded-lg border border-tv-green/30 bg-tv-green/10 p-4 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-tv-green" />
            <div className="text-sm font-semibold text-tv-text">Password updated!</div>
            <p className="mt-1 text-xs text-tv-muted">Redirecting you back to OpenTrade...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {error && (
              <div className="rounded-md border border-tv-red/30 bg-tv-red/10 px-3 py-2 text-xs text-tv-red">
                {error}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-tv-muted">New Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  className="w-full rounded-md border border-tv-border bg-tv-bg px-3 py-2 pr-9 text-xs text-tv-text outline-none focus:border-tv-blue"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tv-muted hover:text-tv-text"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-tv-muted">
                Confirm New Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                placeholder="Re-enter your new password"
                className="w-full rounded-md border border-tv-border bg-tv-bg px-3 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-tv-blue px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-tv-blueHover disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Update Password
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-tv-border pt-3 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-tv-muted transition-colors hover:text-tv-text"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to OpenTrade Charts
          </Link>
        </div>
      </div>
    </div>
  );
}
