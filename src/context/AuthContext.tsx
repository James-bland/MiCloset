import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearPhotoUrlCache } from '../services/storageService';
import type { Profile } from '../types/domain';

interface AuthResult {
  error: string | null;
}

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  isConfigured: boolean;
  signInWithEmail: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deriveDisplayNameFromUser(user: User): string {
  const metaName =
    typeof user.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '';
  if (metaName.length >= 2) return metaName.slice(0, 40);

  const emailPrefix = (user.email ?? 'Usuario').split('@')[0] || 'Usuario';
  const cleaned = emailPrefix.replace(/[._-]+/g, ' ').trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1, 32);
}

function buildSafeSlug(user: User): string {
  const base = (user.email ?? 'user')
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const suffix = user.id.replace(/-/g, '').slice(0, 6);
  return `${base || 'user'}-${suffix}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchOrCreateOwnProfile = useCallback(
    async (user: User): Promise<Profile | null> => {
      if (!supabase) return null;

      const { data, error } = await supabase
        .from('profiles')
        .select('id, user_id, slug, display_name, avatar_color, created_at, updated_at')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!error && data) {
        return data as Profile;
      }

      // Si el administrador creó esta cuenta directamente en Supabase Dashboard,
      // inicializar automáticamente su fila de perfil y sus 4 categorías base.
      const { data: inserted, error: insertError } = await supabase
        .from('profiles')
        .insert({
          user_id: user.id,
          slug: buildSafeSlug(user),
          display_name: deriveDisplayNameFromUser(user),
          avatar_color: '#1D1D1F',
        })
        .select('id, user_id, slug, display_name, avatar_color, created_at, updated_at')
        .single();

      if (insertError) {
        return null;
      }
      return inserted as Profile;
    },
    []
  );

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      if (!supabase) {
        if (mounted) setIsLoading(false);
        return;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      if (!mounted) return;

      const activeSession = sessionData.session;
      setSession(activeSession);

      if (activeSession?.user) {
        const ownProfile = await fetchOrCreateOwnProfile(activeSession.user);
        if (mounted) setProfile(ownProfile);
      } else {
        setProfile(null);
      }

      if (mounted) setIsLoading(false);
    }

    void bootstrap();

    if (!supabase) return () => { mounted = false; };

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);

        if (nextSession?.user) {
          const ownProfile = await fetchOrCreateOwnProfile(nextSession.user);
          if (mounted) setProfile(ownProfile);
        } else {
          setProfile(null);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [fetchOrCreateOwnProfile]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        return {
          error: 'Supabase no está configurado. Verifica tus variables de entorno.',
        };
      }

      const cleanedEmail = email.trim().toLowerCase();
      if (!cleanedEmail || !cleanedEmail.includes('@')) {
        return { error: 'Ingresa un correo electrónico válido.' };
      }

      if (password.length < 6) {
        return { error: 'Ingresa tu contraseña.' };
      }

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanedEmail,
          password,
        });

        if (error || !data.user || !data.session) {
          return {
            error: 'Correo o contraseña incorrectos.',
          };
        }

        const ownProfile = await fetchOrCreateOwnProfile(data.user);
        if (!ownProfile) {
          await supabase.auth.signOut();
          return {
            error: 'No se pudo cargar el perfil autorizado.',
          };
        }

        setSession(data.session);
        setProfile(ownProfile);
        return { error: null };
      } catch {
        return {
          error: 'No se pudo iniciar sesión. Revisa tu conexión e inténtalo de nuevo.',
        };
      }
    },
    [fetchOrCreateOwnProfile]
  );

  const signOut = useCallback(async () => {
    clearPhotoUrlCache();
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        isLoading,
        isConfigured: Boolean(supabase),
        signInWithEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  }
  return ctx;
}
