'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useTrading } from '@/lib/store';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  KeyRound,
  Loader2,
  LogOut,
  RefreshCw,
  Save,
  Shield,
  UploadCloud,
  User,
  X,
} from 'lucide-react';

export function AccountModal() {
  const {
    user,
    profile,
    accountModalOpen,
    setAccountModalOpen,
    updateProfile,
    updatePassword,
    signOut,
  } = useAuth();
  const {
    watchlist,
    savedLayouts,
    drawings,
    alerts,
    savedScripts,
    journalNotes,
    cashBalance,
    positions,
    closedTrades,
    cloudSyncStatus,
    cloudSyncError,
    lastSyncedAt,
    syncNow,
    uploadLocalToCloud,
    pushToast,
  } = useTrading();

  const [tab, setTab] = useState<'profile' | 'sync' | 'security'>('profile');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (accountModalOpen) {
      setFullName(
        profile?.full_name ||
          (user?.user_metadata?.full_name as string) ||
          user?.email?.split('@')[0] ||
          ''
      );
      setUsername(profile?.username || '');
      setProfileMsg(null);
      setPwdMsg(null);
    }
  }, [accountModalOpen, profile, user]);

  useEffect(() => {
    if (!accountModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [accountModalOpen, setAccountModalOpen]);

  if (!accountModalOpen || !user) return null;

  const displayName =
    profile?.full_name ||
    (user.user_metadata?.full_name as string) ||
    user.email?.split('@')[0] ||
    'Trader';

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'OT';

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const res = await updateProfile({
        full_name: fullName,
        username: username.trim() || null,
      });
      if (res.ok) {
        setProfileMsg({ type: 'ok', text: 'Profile updated successfully.' });
        pushToast('Profile Saved', 'Your account details have been updated.', 'success');
      } else {
        setProfileMsg({ type: 'err', text: res.error ?? 'Failed to update profile.' });
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPassword.length < 6) {
      setPwdMsg({ type: 'err', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: 'err', text: 'Passwords do not match.' });
      return;
    }
    setSavingPwd(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.ok) {
        setPwdMsg({ type: 'ok', text: 'Password updated successfully.' });
        setNewPassword('');
        setConfirmPassword('');
        pushToast('Security Updated', 'Your password has been changed.', 'success');
      } else {
        setPwdMsg({ type: 'err', text: res.error ?? 'Failed to update password.' });
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
  };

  const syncBusy = cloudSyncStatus === 'loading' || cloudSyncStatus === 'syncing';

  return (
    <div
      onClick={() => setAccountModalOpen(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tv-popover flex h-[480px] w-[94vw] max-w-[600px] flex-col overflow-hidden rounded-xl text-xs"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-tv-border px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-tv-blue text-xs font-bold text-white">
              {initials}
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-tv-text">
                <span>{displayName}</span>
                <span className="rounded bg-tv-blue/15 px-1.5 py-0.5 text-[10px] font-semibold text-tv-blue">
                  CLOUD SYNC
                </span>
              </div>
              <div className="text-[11px] text-tv-muted">{user.email}</div>
            </div>
          </div>
          <button
            onClick={() => setAccountModalOpen(false)}
            className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          {/* Left Navigation */}
          <div className="flex w-[155px] shrink-0 flex-col justify-between border-r border-tv-border bg-tv-surface2/40 p-2">
            <div className="space-y-0.5">
              <button
                onClick={() => setTab('profile')}
                className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left font-medium transition-colors ${
                  tab === 'profile'
                    ? 'bg-tv-blue/15 font-semibold text-tv-blue'
                    : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                Profile
              </button>
              <button
                onClick={() => setTab('sync')}
                className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left font-medium transition-colors ${
                  tab === 'sync'
                    ? 'bg-tv-blue/15 font-semibold text-tv-blue'
                    : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                Cloud Database
              </button>
              <button
                onClick={() => setTab('security')}
                className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left font-medium transition-colors ${
                  tab === 'security'
                    ? 'bg-tv-blue/15 font-semibold text-tv-blue'
                    : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Security
              </button>
            </div>

            <button
              onClick={handleSignOut}
              className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left font-medium text-tv-red transition-colors hover:bg-tv-red/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>

          {/* Right Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {tab === 'profile' && (
              <form onSubmit={handleProfileSave} className="space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-tv-text">Trader Profile</h3>
                  <p className="mt-0.5 text-[11px] text-tv-muted">
                    Stored in Supabase Postgres (<code className="font-mono">public.profiles</code>)
                  </p>
                </div>

                {profileMsg && (
                  <div
                    className={`rounded-md border px-3 py-2 text-[11.5px] ${
                      profileMsg.type === 'ok'
                        ? 'border-tv-green/35 bg-tv-green/10 text-tv-green'
                        : 'border-tv-red/35 bg-tv-red/10 text-tv-red'
                    }`}
                  >
                    {profileMsg.text}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={user.email ?? ''}
                    disabled
                    className="w-full rounded-md border border-tv-border bg-tv-surface2/60 px-3 py-2 text-xs text-tv-muted"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your display name"
                    className="w-full rounded-md border border-tv-border bg-tv-bg px-3 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                    Username (optional)
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. quant_trader"
                    className="w-full rounded-md border border-tv-border bg-tv-bg px-3 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-1.5 rounded-md bg-tv-blue px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-tv-blueHover disabled:opacity-50"
                  >
                    {savingProfile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Save Profile
                  </button>
                </div>
              </form>
            )}

            {tab === 'sync' && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-tv-text">Supabase Cloud Sync</h3>
                    <p className="mt-0.5 text-[11px] text-tv-muted">
                      Your workspace automatically syncs to PostgreSQL with Row Level Security.
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ${
                      cloudSyncStatus === 'synced'
                        ? 'bg-tv-green/15 text-tv-green'
                        : syncBusy
                        ? 'bg-tv-blue/15 text-tv-blue'
                        : cloudSyncStatus === 'schema_missing'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-tv-red/15 text-tv-red'
                    }`}
                  >
                    {cloudSyncStatus === 'synced' && <CheckCircle2 className="h-3 w-3" />}
                    {syncBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    {cloudSyncStatus === 'schema_missing' && <AlertTriangle className="h-3 w-3" />}
                    {cloudSyncStatus === 'error' && <CloudOff className="h-3 w-3" />}
                    {cloudSyncStatus === 'synced'
                      ? 'Synced'
                      : cloudSyncStatus === 'loading'
                      ? 'Loading...'
                      : cloudSyncStatus === 'syncing'
                      ? 'Syncing...'
                      : cloudSyncStatus === 'schema_missing'
                      ? 'Setup Needed'
                      : 'Sync Error'}
                  </span>
                </div>

                {cloudSyncStatus === 'schema_missing' && (
                  <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-[11px] text-amber-200">
                    <div className="font-semibold text-amber-300">
                      Initialize Supabase Database Tables
                    </div>
                    <p className="mt-1 leading-relaxed text-amber-200/90">
                      Your account is authenticated, but the OpenTrade database tables have not been
                      created in Supabase yet. Open your Supabase Dashboard &rarr;{' '}
                      <strong>SQL Editor</strong> and run{' '}
                      <code className="rounded bg-black/30 px-1 py-0.5 font-mono">
                        opentradewebapp/supabase/schema.sql
                      </code>
                      , then click <strong>Sync Now</strong>.
                    </p>
                  </div>
                )}

                {cloudSyncError && cloudSyncStatus === 'error' && (
                  <div className="rounded-md border border-tv-red/35 bg-tv-red/10 px-3 py-2 text-[11px] text-tv-red">
                    {cloudSyncError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Watchlist Symbols', value: String(watchlist.length) },
                    { label: 'Saved Layouts', value: String(savedLayouts.length) },
                    { label: 'Chart Drawings', value: String(drawings.length) },
                    { label: 'Price Alerts', value: String(alerts.length) },
                    { label: 'Pine Scripts', value: String(savedScripts.length) },
                    { label: 'Journal Notes', value: String(journalNotes.length) },
                    {
                      label: 'Paper Cash',
                      value: `$${cashBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
                    },
                    {
                      label: 'Open / Closed Trades',
                      value: `${positions.length} / ${closedTrades.length}`,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-md border border-tv-border bg-tv-surface2/40 px-3 py-2"
                    >
                      <div className="text-[10.5px] text-tv-muted">{item.label}</div>
                      <div className="mt-0.5 text-xs font-bold text-tv-text tabular-nums">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-tv-border pt-3">
                  <div className="flex items-center gap-1.5 text-[11px] text-tv-muted">
                    <Cloud className="h-3.5 w-3.5 text-tv-blue" />
                    {lastSyncedAt
                      ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
                      : 'Not synced yet'}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => uploadLocalToCloud()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-tv-border px-3 py-1.5 text-xs font-medium text-tv-text transition-colors hover:bg-tv-hover disabled:opacity-50"
                    >
                      <UploadCloud className="h-3.5 w-3.5 text-tv-blue" />
                      Push Local State
                    </button>
                    <button
                      type="button"
                      disabled={syncBusy}
                      onClick={() => syncNow()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-tv-blue px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-tv-blueHover disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                      Sync Now
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tab === 'security' && (
              <form onSubmit={handlePasswordSave} className="space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-tv-text">Account Security</h3>
                  <p className="mt-0.5 text-[11px] text-tv-muted">
                    Update your Supabase authentication password.
                  </p>
                </div>

                {pwdMsg && (
                  <div
                    className={`rounded-md border px-3 py-2 text-[11.5px] ${
                      pwdMsg.type === 'ok'
                        ? 'border-tv-green/35 bg-tv-green/10 text-tv-green'
                        : 'border-tv-red/35 bg-tv-red/10 text-tv-red'
                    }`}
                  >
                    {pwdMsg.text}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    className="w-full rounded-md border border-tv-border bg-tv-bg px-3 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-tv-muted">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Re-enter password"
                    className="w-full rounded-md border border-tv-border bg-tv-bg px-3 py-2 text-xs text-tv-text outline-none focus:border-tv-blue"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingPwd}
                  className="inline-flex items-center gap-1.5 rounded-md bg-tv-blue px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-tv-blueHover disabled:opacity-50"
                >
                  {savingPwd ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  Update Password
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
