export interface AppEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  isSupabaseConfigured: boolean;
  baseUrl: string;
}

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

const hasValidUrl =
  supabaseUrl.startsWith('https://') && !supabaseUrl.includes('tu-proyecto');
const hasValidKey =
  supabaseAnonKey.length > 20 && !supabaseAnonKey.includes('tu-clave');

export const env: AppEnv = {
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured: hasValidUrl && hasValidKey,
  baseUrl: import.meta.env.BASE_URL,
};
