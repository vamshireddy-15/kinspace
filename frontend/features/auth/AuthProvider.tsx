import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Profile } from '../../../others/shared/schemas/identity';
import { clearAllOfflineItineraries } from '@/lib/offline-itinerary';
import { bootstrapProfile, profileRequest, supabase } from './client';

type Result = {
  token: string;
  profile: Profile | null;
  created: boolean;
  error: boolean;
  attempt: number;
};
type AuthState = {
  session: Session | null | undefined;
  profile: Profile | null;
  checking: boolean;
  failed: boolean;
  justCreated: boolean;
  finishWelcome: () => void;
  retry: () => void;
  saveName: (name: string) => Promise<void>;
  savePreferences: (patch: { display_name?: string; preferred_timezone?: string }) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('Auth provider missing');
  return value;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [welcomed, setWelcomed] = useState<string | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      const nextUserId = next?.user.id ?? null;
      const prevUserId = prevUserIdRef.current;
      // Clear user-scoped offline itineraries immediately on sign-out or account switch.
      if ((!nextUserId && prevUserId) || (nextUserId && prevUserId && nextUserId !== prevUserId)) {
        clearAllOfflineItineraries();
      }
      prevUserIdRef.current = nextUserId;
      setSession(next);
      if (!next) {
        setResult(null);
        setWelcomed(null);
      }
    });
    return () => subscription.unsubscribe();
  }, []);
  const token = session?.access_token;
  useEffect(() => {
    if (!token) return;
    let active = true;
    void bootstrapProfile(token)
      .then((value) => {
        if (active)
          setResult({ token, profile: value.data, created: value.created, error: false, attempt });
      })
      .catch(() => {
        if (active) setResult({ token, profile: null, created: false, error: true, attempt });
      });
    return () => {
      active = false;
    };
  }, [token, attempt]);

  const current = result?.token === token && result?.attempt === attempt ? result : null;
  const profile = current?.profile ?? null;
  const checking = session === undefined || (!!session && !current);
  const failed = current?.error ?? false;
  const justCreated = !!current?.created && welcomed !== profile?.id;
  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        checking,
        failed,
        justCreated,
        finishWelcome: () => setWelcomed(profile?.id ?? null),
        retry: () => setAttempt((a) => a + 1),
        saveName: async (name) => {
          if (!token || !current?.profile) throw new Error('No active profile');
          const value = await profileRequest(token, 'PATCH', name);
          setResult((prev) => (prev?.token === token ? { ...prev, profile: value.data } : prev));
        },
        savePreferences: async (patch) => {
          if (!token || !current?.profile) throw new Error('No active profile');
          const value = await profileRequest(token, 'PATCH', patch);
          setResult((prev) => (prev?.token === token ? { ...prev, profile: value.data } : prev));
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
