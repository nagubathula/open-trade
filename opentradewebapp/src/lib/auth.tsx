'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { UserProfile } from '@/types/database';

export type AuthModalTab = 'signin' | 'signup' | 'magic_link' | 'forgot_password';

interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsEmailConfirmation?: boolean;
  message?: string;
}

interface AuthContextValue {
  configured: boolean;
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  authModalOpen: boolean;
  authModalTab: AuthModalTab;
  openAuthModal: (tab?: AuthModalTab) => void;
  closeAuthModal: () => void;
  setAuthModalTab: (tab: AuthModalTab) => void;
  accountModalOpen: boolean;
  setAccountModalOpen: (open: boolean) => void;
  signInWithPassword: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithPassword: (
    email: string,
    password: string,
    fullName?: string
  ) => Promise<AuthActionResult>;
  signInWithMagicLink: (email: string) => Promise<AuthActionResult>;
  signInWithOAuth: (provider: 'google' | 'github') => Promise<AuthActionResult>;
  resetPasswordForEmail: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  updateProfile: (patch: {
    full_name?: string;
    username?: string | null;
    avatar_url?: string;
  }) => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(configured);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('signin');
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch('/api/profile', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      if (json.ok && json.profile) {
        setProfile(json.profile as UserProfile);
      }
    } catch {
      // Ignore transient network failures
    }
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setUser(data.session?.user ?? null);
        setLoading(false);
        if (data.session?.user) {
          fetchProfile();
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(false);
      if (nextSession?.user) {
        fetchProfile();
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const openAuthModal = useCallback((tab: AuthModalTab = 'signin') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const supabase = createClient();
      if (!supabase) return { ok: false, error: 'Supabase credentials are not configured.' };

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return { ok: false, error: error.message };
      }
      setAuthModalOpen(false);
      return { ok: true };
    },
    []
  );

  const signUpWithPassword = useCallback(
    async (
      email: string,
      password: string,
      fullName?: string
    ): Promise<AuthActionResult> => {
      const supabase = createClient();
      if (!supabase) return { ok: false, error: 'Supabase credentials are not configured.' };

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName?.trim() || email.trim().split('@')[0],
          },
          ...(origin ? { emailRedirectTo: `${origin}/auth/callback` } : {}),
        },
      });

      if (error) {
        return { ok: false, error: error.message };
      }

      if (data.user && !data.session) {
        return {
          ok: true,
          needsEmailConfirmation: true,
          message: 'Check your email inbox to confirm your account, then sign in.',
        };
      }

      setAuthModalOpen(false);
      return { ok: true };
    },
    []
  );

  const signInWithMagicLink = useCallback(async (email: string): Promise<AuthActionResult> => {
    const supabase = createClient();
    if (!supabase) return { ok: false, error: 'Supabase credentials are not configured.' };

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        ...(origin ? { emailRedirectTo: `${origin}/auth/callback` } : {}),
      },
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    return {
      ok: true,
      message: 'Magic sign-in link sent! Check your email inbox to continue.',
    };
  }, []);

  const signInWithOAuth = useCallback(
    async (provider: 'google' | 'github'): Promise<AuthActionResult> => {
      const supabase = createClient();
      if (!supabase) return { ok: false, error: 'Supabase credentials are not configured.' };

      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${origin}/auth/callback`,
        },
      });

      if (error) {
        return { ok: false, error: error.message };
      }
      return { ok: true };
    },
    []
  );

  const resetPasswordForEmail = useCallback(async (email: string): Promise<AuthActionResult> => {
    const supabase = createClient();
    if (!supabase) return { ok: false, error: 'Supabase credentials are not configured.' };

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${origin}/auth/callback?next=/reset-password`,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    return {
      ok: true,
      message: 'Password reset link sent! Check your email to set a new password.',
    };
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<AuthActionResult> => {
    const supabase = createClient();
    if (!supabase) return { ok: false, error: 'Supabase credentials are not configured.' };

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true, message: 'Password updated successfully.' };
  }, []);

  const updateProfile = useCallback(
    async (patch: {
      full_name?: string;
      username?: string | null;
      avatar_url?: string;
    }): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          return { ok: false, error: json.error || 'Failed to update profile.' };
        }
        if (json.profile) {
          setProfile(json.profile as UserProfile);
        }
        return { ok: true, message: 'Profile saved.' };
      } catch {
        return { ok: false, error: 'Network error while updating profile.' };
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setProfile(null);
    setAccountModalOpen(false);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      user,
      session,
      profile,
      loading,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      setAuthModalTab,
      accountModalOpen,
      setAccountModalOpen,
      signInWithPassword,
      signUpWithPassword,
      signInWithMagicLink,
      signInWithOAuth,
      resetPasswordForEmail,
      updatePassword,
      updateProfile,
      refreshProfile: fetchProfile,
      signOut,
    }),
    [
      configured,
      user,
      session,
      profile,
      loading,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
      accountModalOpen,
      signInWithPassword,
      signUpWithPassword,
      signInWithMagicLink,
      signInWithOAuth,
      resetPasswordForEmail,
      updatePassword,
      updateProfile,
      fetchProfile,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
