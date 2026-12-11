import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { AuthContextType, UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { getUserClasses, normalizeClasses } from '@/lib/users/classMembership';
import {
  MULTIPLE_LOGIN_MATCHES_MESSAGE,
  resolveLoginEmail,
} from '@/lib/auth/resolveLoginEmail';
import { Session, User } from '@supabase/supabase-js';

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Student account used when an admin toggles "Switch to User" (auth session stays admin). */
export const ADMIN_USER_VIEW_TARGET = '4atest@superleekam.edu.hk';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessionUser, setSessionUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [realIsSuperAdmin, setRealIsSuperAdmin] = useState(false);
  const [realIsSuperAdminLoading, setRealIsSuperAdminLoading] = useState(true);
  const currentUserIdRef = React.useRef<string | null>(null);

  // Helper to map Supabase User to App UserProfile
  const mapUserToProfile = (supabaseUser: User): UserProfile => {
    return {
      id: supabaseUser.id,
      email: supabaseUser.email,
      username: supabaseUser.email?.split('@')[0] || 'user', // Fallback username
      role: (supabaseUser.user_metadata?.role as 'admin' | 'class_staff' | 'user') || 'user',
      display_name: supabaseUser.user_metadata?.display_name || supabaseUser.email?.split('@')[0],
      avatar_url: supabaseUser.user_metadata?.avatar_url,
      force_password_change: false, // Default
      created_at: supabaseUser.created_at,
      updated_at: supabaseUser.updated_at || supabaseUser.created_at,
      accent_preference: supabaseUser.user_metadata?.accent_preference || 'en-GB',
      classes: normalizeClasses(
        supabaseUser.user_metadata?.classes ?? supabaseUser.user_metadata?.class,
      ),
      class: supabaseUser.user_metadata?.class,
      // Default permissions to true for simplicity or based on role
      can_access_proofreading: true,
      can_access_spelling: true,
      can_access_learning_hub: true,
      can_access_spaced_repetition: true,
      proofreading_level: supabaseUser.user_metadata?.proofreading_level || 1,
      reading_level: supabaseUser.user_metadata?.reading_level || 1,
      spelling_level: supabaseUser.user_metadata?.spelling_level || 1,
      memorization_level: supabaseUser.user_metadata?.memorization_level || 1,
      voice_preference: supabaseUser.user_metadata?.voice_preference || null,
      navigation_permissions: {}, // Default empty
    };
  };

  const fetchFullProfile = async (userId: string): Promise<Partial<UserProfile>> => {
    try {
      const { data, error } = await (supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle() as any);

      if (error) {
        console.warn('[AuthContext] Error fetching full profile:', error);
        return {};
      }
      return data || {};
    } catch (err) {
      console.warn('[AuthContext] Exception fetching full profile:', err);
      return {};
    }
  };

  useEffect(() => {
    let cancelled = false;
    // Never leave the shell stuck on "Loading..." if auth storage/network hangs.
    const unblockTimer = window.setTimeout(() => {
      if (cancelled) return;
      setLoading((prev) => {
        if (!prev) return prev;
        console.warn('[AuthContext] Auth bootstrap timed out — unblocking UI');
        return false;
      });
      setProfileLoaded(true);
    }, 8000);

    // 1. Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      setSession(session);
      if (session?.user) {
        currentUserIdRef.current = session.user.id;
        const profile = mapUserToProfile(session.user);
        setSessionUser(profile);
        
        // Fetch full profile
        fetchFullProfile(session.user.id).then(fullData => {
          if (cancelled) return;
          setSessionUser((prev: UserProfile | null) => prev ? { ...prev, ...fullData } : null);
          setProfileLoaded(true);
          console.log(`[AuthContext] Session initialized. User ID: ${session.user.id}, Role: ${fullData.role || 'user'}`);
        }).catch(err => {
          console.error('[AuthContext] Initial profile fetch failed:', err);
          setProfileLoaded(true); // Still mark as loaded to unblock app
        }).finally(() => {
          if (!cancelled) setLoading(false);
        });
      } else {
        setSessionUser(null);
        setProfileLoaded(true);
        setLoading(false);
      }
    }).catch((err) => {
      console.error('[AuthContext] getSession failed:', err);
      if (!cancelled) {
        setSessionUser(null);
        setProfileLoaded(true);
        setLoading(false);
      }
    });

    // 2. Listen for changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      setSession(session);
      
      if (session?.user) {
        const isNewUser = currentUserIdRef.current !== session.user.id;
        currentUserIdRef.current = session.user.id;
        
        if (isNewUser) {
          const profile = mapUserToProfile(session.user);
          setSessionUser(profile);
          setProfileLoaded(false); // Reset on auth change
          setLoading(true);

          fetchFullProfile(session.user.id).then(fullData => {
            if (cancelled) return;
            setSessionUser(prev => prev ? { ...prev, ...fullData } : null);
            setProfileLoaded(true);
          }).finally(() => {
            if (!cancelled) setLoading(false);
          });
        } else if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          // In the background, refresh the profile without blacking out the app
          fetchFullProfile(session.user.id).then(fullData => {
            if (cancelled) return;
            setSessionUser(prev => prev ? { ...prev, ...fullData } : null);
          });
        }
      } else {
        currentUserIdRef.current = null;
        setSessionUser(null);
        setProfileLoaded(true);
        setLoading(false);
      }
    });

    // Drop realtime sockets before BFCache freezes the page (avoids noisy console failures).
    const handlePageHide = () => {
      void supabase.removeAllChannels();
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      cancelled = true;
      window.clearTimeout(unblockTimer);
      window.removeEventListener('pagehide', handlePageHide);
      subscription.unsubscribe();
    };
  }, []);

  // Proactive self-healing synchronization (Optimized)
  useEffect(() => {
    if (session?.user?.id && profileLoaded) {
      // Avoid redundant syncs in the same session
      const syncKey = `synced_${session.user.id}`;
      if (sessionStorage.getItem(syncKey)) {
        console.log('[AuthContext] User already synced in this session, skipping proactive check.');
        return;
      }

      console.log('[AuthContext] Session active, performing optimized self-sync check...');
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      
      // Pass metadata directly to avoid expensive getUserById call in Edge Function
      supabase.functions.invoke('user-management/sync-current-user', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': anonKey
        },
        body: { 
          userId: session.user.id,
          email: session.user.email,
          metadata: session.user.user_metadata
        }
      }).then(() => {
        sessionStorage.setItem(syncKey, 'true');
      }).catch(err => {
        console.warn('[AuthContext] Proactive sync failed (non-critical):', err);
      });
    }
  }, [session?.user?.id, session?.access_token]);


  const signIn = async (emailOrUsername: string, password: string) => {
    try {
      const resolved = await resolveLoginEmail(emailOrUsername);

      if (resolved.error) {
        return { error: resolved.error };
      }

      if (resolved.multipleMatches) {
        return { error: new Error(MULTIPLE_LOGIN_MATCHES_MESSAGE) };
      }

      // No DB match: still attempt auth with the raw input so failures look generic.
      const email = resolved.email ?? emailOrUsername.trim().toLowerCase();

      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error };
      }

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signOut = useCallback(async () => {
    // Mark intentional sign-out so /login does not bounce back on residual session.
    sessionStorage.setItem('force_login_view', '1');
    setSessionUser(null);
    setSession(null);
    currentUserIdRef.current = null;

    // Prefer local scope; cap wait so a hung global revoke never blocks redirect.
    try {
      await Promise.race([
        supabase.auth.signOut({ scope: 'local' }),
        new Promise<void>((resolve) => setTimeout(resolve, 500)),
      ]);
    } catch {
      // Ignore — navigation below is mandatory.
    }

    window.location.replace(`${window.location.origin}/login`);
  }, []);

  const changePassword = async (
    _currentPassword: string | undefined, // Not used in standard update, but kept for signature compatibility
    newPassword: string,
    _verificationCode?: string
  ) => {
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) {
        return { error };
      }

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const updateAccentPreference = useCallback(async (accent: string) => {
    if (!sessionUser) return;

    // Optimistic update
    setSessionUser(prev => prev ? { ...prev, accent_preference: accent } : null);

    // Save to user_metadata (portable preference storage)
    const { error } = await supabase.auth.updateUser({
      data: { accent_preference: accent }
    });

    if (error) {
      console.error('Failed to update accent preference', error);
    }
  }, [sessionUser]);

  const updateVoicePreference = useCallback(async (voiceName: string, voiceLang: string, voiceURI: string) => {
    if (!sessionUser) return;

    const voicePref = { voiceName, voiceLang, voiceURI };

    // Optimistic update
    setSessionUser(prev => prev ? { ...prev, voice_preference: voicePref } : null);

    // Save to user_metadata
    const { error } = await supabase.auth.updateUser({
      data: { voice_preference: voicePref }
    });

    if (error) {
      console.error('Failed to update voice preference', error);
    }
  }, [sessionUser]);

  const [isUserView, setIsUserView] = useState(false);
  const [isMobileEmulator, setIsMobileEmulator] = useState(false);
  const [testUserId, setTestUserId] = useState<string | null>(null);
  const [testUserPermissions, setTestUserPermissions] = useState<Record<string, boolean>>({});
  const [testUserDisplayName, setTestUserDisplayName] = useState<string>('4atest');
  const [testUserLevels, setTestUserLevels] = useState<{
    memorization_level: number;
    spelling_level: number;
    proofreading_level: number;
    reading_rearranging_level: number;
    reading_proofreading_level: number;
  } | null>(null);
  const [impersonatedAdminId, setImpersonatedAdminId] = useState<string | null>(null);

  const refreshUserViewTarget = useCallback(async () => {
    if (sessionUser?.role !== 'admin') {
      setTestUserId(null);
      setTestUserPermissions({});
      setTestUserDisplayName('4atest');
      setTestUserLevels(null);
      return;
    }

    try {
      // Note: public.users has no `reading_level` column — do not select it (breaks the whole prefetch).
      const { data, error } = await supabase
        .from('users' as any)
        .select(
          'id, display_name, navigation_permissions, memorization_level, spelling_level, proofreading_level, reading_rearranging_level, reading_proofreading_level',
        )
        .eq('username', ADMIN_USER_VIEW_TARGET)
        .maybeSingle();

      if (error) {
        console.error('Failed to refresh Switch-to-User target:', error);
        return;
      }
      if (!data) return;

      const row = data as any;
      setTestUserId(row.id);
      setTestUserDisplayName(row.display_name || '4atest');
      setTestUserPermissions(
        (row.navigation_permissions as Record<string, boolean>) || {},
      );
      setTestUserLevels({
        memorization_level: row.memorization_level || 1,
        spelling_level: row.spelling_level || 1,
        proofreading_level: row.proofreading_level || 1,
        reading_rearranging_level: row.reading_rearranging_level || 1,
        reading_proofreading_level: row.reading_proofreading_level || 1,
      });
    } catch (err) {
      console.error('Failed to refresh Switch-to-User target:', err);
    }
  }, [sessionUser?.role]);

  const applyUserViewPermissions = useCallback(
    (userId: string, permissions: Record<string, boolean>) => {
      if (!userId || !testUserId || userId !== testUserId) return;
      setTestUserPermissions(permissions || {});
    },
    [testUserId],
  );

  // Prefetch Switch-to-User target while admin is signed in (avoid race on toggle)
  useEffect(() => {
    if (sessionUser?.role !== 'admin') {
      setTestUserId(null);
      setTestUserPermissions({});
      setTestUserDisplayName('4atest');
      setTestUserLevels(null);
      return;
    }

    let cancelled = false;
    void refreshUserViewTarget().then(() => {
      if (cancelled) return;
    });

    return () => {
      cancelled = true;
    };
  }, [sessionUser?.id, sessionUser?.role, refreshUserViewTarget]);

  // Re-fetch permissions every time admin enters User view (picks up Navigation Management saves)
  useEffect(() => {
    if (!isUserView || sessionUser?.role !== 'admin') return;
    void refreshUserViewTarget();
  }, [isUserView, sessionUser?.role, refreshUserViewTarget]);

  // Check for super admin status for the real session user
  useEffect(() => {
    if (sessionUser?.id) {
      setRealIsSuperAdminLoading(true);
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      supabase.functions.invoke('auth/check-super-admin', {
        headers: {
          'Authorization': `Bearer ${session?.access_token || anonKey}`,
          'apikey': anonKey
        },
        body: { adminUserId: sessionUser.id }
      }).then(({ data }) => {
        if (data && data.isSuperAdmin) {
          setRealIsSuperAdmin(true);
          // Auto-sync the role in memory in case auth metadata is stale
          if (sessionUser.role !== 'admin') {
            setSessionUser(prev => prev ? { ...prev, role: 'admin' } : null);
          }
        } else {
          setRealIsSuperAdmin(false);
        }
      }).catch(err => {
        console.error('Failed to verify super admin status:', err);
        setRealIsSuperAdmin(false);
      }).finally(() => {
        setRealIsSuperAdminLoading(false);
      });
    } else {
      setRealIsSuperAdminLoading(false);
    }
  }, [sessionUser?.id, session?.access_token]);

  // Prevent impersonating yourself
  useEffect(() => {
    if (impersonatedAdminId && sessionUser?.id === impersonatedAdminId) {
      console.warn('Automatically clearing self-impersonation');
      setImpersonatedAdminId(null);
    }
  }, [impersonatedAdminId, sessionUser?.id]);

  const toggleViewMode = useCallback(() => {
    setIsUserView((prev) => !prev);
  }, []);

  const isAdmin = sessionUser?.role === 'admin' && !isUserView;
  const isClassStaff = sessionUser?.role === 'class_staff' && !isUserView;
  const isStaff = isAdmin || isClassStaff;
  const accentPreference = sessionUser?.accent_preference || 'en-GB';
  const voicePreference = sessionUser?.voice_preference || null;

  const [impersonatedAdminProfile, setImpersonatedAdminProfile] = useState<UserProfile | null>(null);

  // Fetch impersonated admin profile
  useEffect(() => {
    if (impersonatedAdminId) {
      (supabase
        .from('users' as any)
        .select('id,username,display_name,role,created_at,navigation_permissions')
        .eq('id', impersonatedAdminId)
        .maybeSingle() as any)
        .then(({ data }: any) => {
          if (data && !('error' in data)) {
            const profileData = data as any;
            setImpersonatedAdminProfile({
              id: profileData.id,
              email: profileData.username,
              username: profileData.username?.split('@')[0] || 'admin',
              role: profileData.role as 'admin' | 'user',
              display_name: profileData.display_name || profileData.username?.split('@')[0],
              created_at: profileData.created_at,
              updated_at: profileData.created_at,
              can_access_proofreading: true,
              can_access_spelling: true,
              can_access_learning_hub: true,
              can_access_spaced_repetition: true,
              proofreading_level: profileData.proofreading_level || 1,
              reading_level: profileData.reading_level || 1,
              spelling_level: profileData.spelling_level || 1,
              voice_preference: profileData.voice_preference || null,
              navigation_permissions: profileData.navigation_permissions || {},
            } as UserProfile);
          }
        });
    } else {
      setImpersonatedAdminProfile(null);
    }
  }, [impersonatedAdminId]);

  // Effective user for the rest of the app (allows admin to see test user assignments or impersonate other admins)
  const effectiveUser = useMemo(() => {
    if (sessionUser?.role === 'admin') {
      // Always spoof student identity while Switch to User is on — even if prefetch
      // has not finished — so UI never treats the session as admin (nav / Saved gates).
      if (isUserView) {
        return {
          ...sessionUser!,
          ...(testUserId ? { id: testUserId } : {}),
          email: ADMIN_USER_VIEW_TARGET,
          username: '4atest',
          display_name: testUserDisplayName || '4atest',
          role: 'user' as const,
          navigation_permissions: testUserPermissions,
          memorization_level: testUserLevels?.memorization_level ?? 1,
          spelling_level: testUserLevels?.spelling_level ?? 1,
          proofreading_level: testUserLevels?.proofreading_level ?? 1,
          reading_rearranging_level: testUserLevels?.reading_rearranging_level ?? 1,
          reading_proofreading_level: testUserLevels?.reading_proofreading_level ?? 1,
        };
      }
      if (impersonatedAdminProfile) {
        return impersonatedAdminProfile;
      }
    }
    return sessionUser;
  }, [sessionUser, isUserView, testUserId, testUserDisplayName, testUserPermissions, testUserLevels, impersonatedAdminProfile]);

  const value = useMemo(() => ({
    user: effectiveUser,
    profile: effectiveUser,
    session,
    loading,
    isLoading: loading || !profileLoaded,
    profileLoaded,
    signIn,
    signOut,
    changePassword,
    isAdmin,
    isClassStaff,
    isStaff,
    isUserView,
    toggleViewMode,
    refreshUserViewTarget,
    applyUserViewPermissions,
    isMobileEmulator,
    setIsMobileEmulator,
    accentPreference,
    voicePreference,
    updateAccentPreference,
    updateVoicePreference,
    impersonatedAdminId,
    setImpersonatedAdminId,
    isImpersonating: !!impersonatedAdminId,
    realUser: sessionUser,
    realIsAdmin: sessionUser?.role === 'admin',
    realIsSuperAdmin,
    realIsSuperAdminLoading
  }), [
    effectiveUser,
    session,
    loading,
    profileLoaded,
    signOut,
    isAdmin,
    isClassStaff,
    isStaff,
    isUserView,
    toggleViewMode,
    refreshUserViewTarget,
    applyUserViewPermissions,
    isMobileEmulator,
    accentPreference,
    voicePreference,
    updateAccentPreference,
    updateVoicePreference,
    impersonatedAdminId,
    sessionUser,
    realIsSuperAdmin,
    realIsSuperAdminLoading
  ]);
  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
