import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { api } from '../lib/api';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'volunteer';
  is_active: boolean;
  event_id?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  role: 'admin' | 'volunteer' | null;
  isLoading: boolean;
  signInWithEmail: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  quickLogin: (role: 'admin' | 'volunteer') => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load user role and active status from event_staff in DB
  const resolveUserRole = async (userId: string, email: string, defaultName: string): Promise<AuthUser> => {
    const isRootAdmin = email.toLowerCase() === 'ecellniet@niet.co.in';
    if (isRootAdmin) {
      return {
        id: userId,
        email,
        name: defaultName && defaultName !== 'Staff Member' ? defaultName : 'E-Cell NIET',
        role: 'admin',
        is_active: true
      };
    }

    // 1. Try authoritative backend check from /api/auth/me
    try {
      const meData = await api.getMe();
      if (meData?.success && meData.user) {
        return {
          id: meData.user.id || userId,
          email: meData.user.email || email,
          name: defaultName,
          role: meData.user.role,
          is_active: meData.user.isActive !== false,
          event_id: meData.user.eventId
        };
      }
    } catch (e) {
      // Backend lookup fallback
    }

    // 2. Query Supabase directly if connected
    if (supabase) {
      try {
        const userEmail = email.toLowerCase();
        const { data, error } = await supabase
          .from('event_staff')
          .select('role, name, is_active, event_id')
          .or(`user_id.eq.${userId},email.eq.${userEmail}`)
          .order('role', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (data && !error) {
          return {
            id: userId,
            email,
            name: data.name || defaultName,
            role: data.role as 'admin' | 'volunteer',
            is_active: data.is_active !== false,
            event_id: data.event_id
          };
        }
      } catch (e) {
        console.warn('Could not fetch staff role from Supabase, checking fallback:', e);
      }
    }

    // Default fallback
    const isDemoAdmin = email.toLowerCase().includes('admin');
    return {
      id: userId,
      email,
      name: defaultName,
      role: isDemoAdmin ? 'admin' : 'volunteer',
      is_active: isDemoAdmin ? true : false
    };
  };

  const refreshUser = async () => {
    if (user) {
      const updated = await resolveUserRole(user.id, user.email, user.name);
      setUser(updated);
      localStorage.setItem('entry_engine_user', JSON.stringify(updated));
    }
  };

  useEffect(() => {
    // Check saved session in localStorage first
    const saved = localStorage.getItem('entry_engine_user');
    if (saved) {
      try {
        setUser(JSON.parse(saved));
      } catch (e) {
        localStorage.removeItem('entry_engine_user');
      }
    }

    if (supabase) {
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (session?.user) {
          const authUser = await resolveUserRole(
            session.user.id,
            session.user.email || '',
            session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Staff Member'
          );
          setUser(authUser);
          localStorage.setItem('entry_engine_user', JSON.stringify(authUser));
        }
        setIsLoading(false);
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (session?.user) {
          const authUser = await resolveUserRole(
            session.user.id,
            session.user.email || '',
            session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Staff Member'
          );
          setUser(authUser);
          localStorage.setItem('entry_engine_user', JSON.stringify(authUser));
        } else {
          setUser(null);
          localStorage.removeItem('entry_engine_user');
        }
        setIsLoading(false);
      });

      return () => {
        subscription.unsubscribe();
      };
    } else {
      setIsLoading(false);
    }
  }, []);

  // Email and Password Sign In
  const signInWithEmail = async (email: string, password: string) => {
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        return { success: false, error: error.message };
      }
      if (data.user) {
        const authUser = await resolveUserRole(
          data.user.id,
          data.user.email || email,
          data.user.user_metadata?.full_name || email.split('@')[0]
        );
        setUser(authUser);
        localStorage.setItem('entry_engine_user', JSON.stringify(authUser));
        return { success: true };
      }
    }

    // Local / Development demo login fallback if Supabase not connected yet
    const role: 'admin' | 'volunteer' = email.toLowerCase().includes('admin') ? 'admin' : 'volunteer';
    const authUser: AuthUser = {
      id: `usr_${Date.now()}`,
      email,
      name: email.split('@')[0],
      role,
      is_active: true
    };
    setUser(authUser);
    localStorage.setItem('entry_engine_user', JSON.stringify(authUser));
    return { success: true };
  };

  // Sign Out
  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    localStorage.removeItem('entry_engine_user');
  };

  // Quick Switch for Development / Testing
  const quickLogin = (role: 'admin' | 'volunteer') => {
    const authUser: AuthUser = {
      id: role === 'admin' ? 'admin-lead-01' : 'vol-gate-01',
      email: role === 'admin' ? 'ecellniet@niet.co.in' : 'volunteer@ecellniet.com',
      name: role === 'admin' ? 'Lead Admin' : 'Gate Volunteer',
      role,
      is_active: true
    };
    setUser(authUser);
    localStorage.setItem('entry_engine_user', JSON.stringify(authUser));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || null,
        isLoading,
        signInWithEmail,
        signOut,
        quickLogin,
        refreshUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
