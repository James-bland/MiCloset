import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearPhotoUrlCache } from '../services/storageService';
import {
  buildProfileEmail,
  derivePinPassword,
  isValidPin,
  normalizeProfileSlug,
} from '../lib/pinAuth';
import type { Profile, PublicProfile } from '../types/domain';

interface CreateProfileInput {
  displayName: string;
  pin: string;
  confirmPin: string;
  avatarColor: string;
}

interface AuthResult {
  error: string | null;
}

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  publicProfiles: PublicProfile[];
  isLoading: boolean;
  isLoadingProfiles: boolean;
  isConfigured: boolean;
  refreshPublicProfiles: () => Promise<void>;
  createProfile: (input: CreateProfileInput) => Promise<AuthResult>;
  signInWithPin: (slug: string, pin: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingProfiles, setIsLoadingProfiles] = useState(true);
  const isCreatingProfileRef = useRef(false);

  const fetchOwnProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, user_id, slug, display_name, avatar_color, created_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return null;
    }
    return data as Profile | null;
  }, []);

  const refreshPublicProfiles = useCallback(async () => {
    if (!supabase) {
      setPublicProfiles([]);
      setIsLoadingProfiles(false);
      return;
    }

    setIsLoadingProfiles(true);
    const { data, error } = await supabase.rpc('list_public_profiles');
    if (!error && Array.isArray(data)) {
      setPublicProfiles(data as PublicProfile[]);
    }
    setIsLoadingProfiles(false);
  }, []);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      if (!supabase) {
        if (mounted) {
          setIsLoading(false);
          setIsLoadingProfiles(false);
        }
        return;
      }

      const [{ data: sessionData }] = await Promise.all([
        supabase.auth.getSession(),
        refreshPublicProfiles(),
      ]);

      if (!mounted) return;

      const activeSession = sessionData.session;
      setSession(activeSession);

      if (activeSession?.user) {
        const ownProfile = await fetchOwnProfile(activeSession.user.id);
        if (mounted) {
          setProfile(ownProfile);
        }
      } else {
        setProfile(null);
      }

      if (mounted) {
        setIsLoading(false);
      }
    }

    bootstrap();

    if (!supabase) return () => { mounted = false; };

    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);

        if (isCreatingProfileRef.current) {
          return;
        }

        if (nextSession?.user) {
          const ownProfile = await fetchOwnProfile(nextSession.user.id);
          if (mounted) {
            setProfile(ownProfile);
          }
        } else {
          setProfile(null);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [fetchOwnProfile, refreshPublicProfiles]);

  const createProfile = useCallback(
    async ({
      displayName,
      pin,
      confirmPin,
      avatarColor,
    }: CreateProfileInput): Promise<AuthResult> => {
      if (!supabase) {
        return {
          error: 'Supabase no está configurado. Verifica tus variables de entorno.',
        };
      }

      const cleanedName = displayName.trim();
      if (cleanedName.length < 2 || cleanedName.length > 40) {
        return { error: 'Ingresa un nombre de entre 2 y 40 caracteres.' };
      }

      const slug = normalizeProfileSlug(cleanedName);
      if (slug.length < 2) {
        return {
          error: 'El nombre debe contener al menos 2 letras o números.',
        };
      }

      if (!isValidPin(pin)) {
        return { error: 'El PIN debe contener exactamente 4 dígitos numéricos.' };
      }

      if (pin !== confirmPin) {
        return { error: 'Los PIN no coinciden. Verifica ambos campos.' };
      }

      const slugExists = publicProfiles.some((item) => item.slug === slug);
      if (slugExists) {
        return {
          error:
            'Ya existe un perfil con ese nombre. Selecciónalo en la pestaña "Seleccionar perfil" o usa otro nombre.',
        };
      }

      isCreatingProfileRef.current = true;
      try {
        const email = buildProfileEmail(slug);
        const derivedPassword = await derivePinPassword(slug, pin);

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password: derivedPassword,
          options: {
            data: {
              display_name: cleanedName,
              slug,
            },
          },
        });

        if (signUpError) {
          if (signUpError.message.toLowerCase().includes('already registered')) {
            return {
              error: 'Ya existe un perfil registrado con ese nombre.',
            };
          }
          return {
            error: `No se pudo crear el perfil: ${signUpError.message}`,
          };
        }

        const user = signUpData.user;
        const nextSession = signUpData.session;

        if (!user || !nextSession) {
          return {
            error:
              'Verifica que en Supabase → Authentication → Providers → Email esté desactivada la opción "Confirm email".',
          };
        }

        const { data: createdProfile, error: profileError } = await supabase
          .from('profiles')
          .insert({
            user_id: user.id,
            slug,
            display_name: cleanedName,
            avatar_color: avatarColor,
          })
          .select('id, user_id, slug, display_name, avatar_color, created_at, updated_at')
          .single();

        if (profileError) {
          await supabase.auth.signOut();
          return {
            error: `No se pudo guardar el perfil: ${profileError.message}`,
          };
        }

        setSession(nextSession);
        setProfile(createdProfile as Profile);
        await refreshPublicProfiles();

        return { error: null };
      } catch {
        return {
          error: 'Ocurrió un error inesperado al crear el perfil. Intenta de nuevo.',
        };
      } finally {
        isCreatingProfileRef.current = false;
      }
    },
    [publicProfiles, refreshPublicProfiles]
  );

  const signInWithPin = useCallback(
    async (slug: string, pin: string): Promise<AuthResult> => {
      if (!supabase) {
        return {
          error: 'Supabase no está configurado. Verifica tus variables de entorno.',
        };
      }

      if (!isValidPin(pin)) {
        return { error: 'Introduce un PIN válido de 4 dígitos.' };
      }

      try {
        const email = buildProfileEmail(slug);
        const derivedPassword = await derivePinPassword(slug, pin);

        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password: derivedPassword,
        });

        if (error || !data.user || !data.session) {
          return { error: 'PIN incorrecto. Verifica e inténtalo de nuevo.' };
        }

        const ownProfile = await fetchOwnProfile(data.user.id);
        if (!ownProfile) {
          await supabase.auth.signOut();
          return {
            error: 'No se encontró la información de este perfil.',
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
    [fetchOwnProfile]
  );

  const signOut = useCallback(async () => {
    clearPhotoUrlCache();
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    await refreshPublicProfiles();
  }, [refreshPublicProfiles]);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        publicProfiles,
        isLoading,
        isLoadingProfiles,
        isConfigured: Boolean(supabase),
        refreshPublicProfiles,
        createProfile,
        signInWithPin,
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
