import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, setAuthToken } from '../services/api.ts';
import type { User, UserProfile, UserSettings } from '../types/index.ts';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  settings: UserSettings | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (fullName: string, email: string, password: string, confirmPassword: string) => Promise<User>;
  loginDemo: () => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateLocalProfile: (profile: UserProfile, onboardingCompleted?: boolean) => void;
  updateLocalSettings: (settings: UserSettings) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const data = await apiRequest<{ user: User; profile: UserProfile; settings: UserSettings }>('/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      setSettings(data.settings);
    } catch {
      setUser(null);
      setProfile(null);
      setSettings(null);
      setAuthToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const data = await apiRequest<{ token: string; user: User; profile: UserProfile; settings: UserSettings }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    );
    setAuthToken(data.token);
    setUser(data.user);
    setProfile(data.profile);
    setSettings(data.settings);
    return data.user;
  };

  const register = async (fullName: string, email: string, password: string, confirmPassword: string) => {
    const data = await apiRequest<{ token: string; user: User; profile: UserProfile; settings: UserSettings }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify({ fullName, email, password, confirmPassword }) }
    );
    setAuthToken(data.token);
    setUser(data.user);
    setProfile(data.profile);
    setSettings(data.settings);
    return data.user;
  };

  const loginDemo = async () => {
    const data = await apiRequest<{ token: string; user: User; profile: UserProfile; settings: UserSettings }>(
      '/auth/demo',
      { method: 'POST' }
    );
    setAuthToken(data.token);
    setUser(data.user);
    setProfile(data.profile);
    setSettings(data.settings);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // clear locally regardless
    }
    setAuthToken(null);
    setUser(null);
    setProfile(null);
    setSettings(null);
  };

  const updateLocalProfile = (nextProfile: UserProfile, onboardingCompleted?: boolean) => {
    setProfile(nextProfile);
    if (onboardingCompleted !== undefined) {
      setUser((prev) => (prev ? { ...prev, onboardingCompleted, fullName: nextProfile.fullName || prev.fullName } : prev));
    }
  };

  const updateLocalSettings = (nextSettings: UserSettings) => {
    setSettings(nextSettings);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        settings,
        loading,
        login,
        register,
        loginDemo,
        logout,
        refreshSession,
        updateLocalProfile,
        updateLocalSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
