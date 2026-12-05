import { env } from '../lib/env';
import { getSupabaseClient } from '../lib/supabase';
import type {
  FitnessDailyLog,
  FitnessGoalsInput,
  FitnessManualLogInput,
  FitnessSettings,
} from '../types/fitness';

export class FitnessSchemaMissingError extends Error {
  constructor() {
    super(
      'Faltan las tablas de MiGym en Supabase. Ejecuta la migración 004_migym_fitness.sql en SQL Editor.'
    );
    this.name = 'FitnessSchemaMissingError';
  }
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('fitness_settings') && msg.includes('does not exist') ||
    msg.includes('fitness_daily_logs') && msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function generateSecureHexToken(bytes = 24): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getSyncFitnessEndpointUrl(): string {
  const base = env.supabaseUrl.replace(/\/+$/, '');
  return base ? `${base}/functions/v1/sync-fitness` : '';
}

export async function getOrCreateFitnessSettings(
  userId: string
): Promise<FitnessSettings> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado en este entorno.');
  }

  const { data: existing, error: fetchError } = await supabase
    .from('fitness_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (fetchError) {
    if (isMissingTableError(fetchError)) {
      throw new FitnessSchemaMissingError();
    }
    throw new Error(fetchError.message);
  }

  if (existing) {
    return existing as FitnessSettings;
  }

  const newToken = generateSecureHexToken(24);
  const { data: created, error: insertError } = await supabase
    .from('fitness_settings')
    .insert({
      user_id: userId,
      move_goal: 500,
      exercise_goal: 30,
      stand_goal: 12,
      steps_goal: 8000,
      sync_token: newToken,
    })
    .select('*')
    .single();

  if (insertError) {
    if (isMissingTableError(insertError)) {
      throw new FitnessSchemaMissingError();
    }
    throw new Error(insertError.message);
  }

  return created as FitnessSettings;
}

export async function updateFitnessGoals(
  userId: string,
  goals: FitnessGoalsInput
): Promise<FitnessSettings> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const { data, error } = await supabase
    .from('fitness_settings')
    .update({
      move_goal: Math.max(50, Math.min(10000, Math.round(goals.move_goal))),
      exercise_goal: Math.max(5, Math.min(1440, Math.round(goals.exercise_goal))),
      stand_goal: Math.max(1, Math.min(24, Math.round(goals.stand_goal))),
      steps_goal: Math.max(500, Math.min(100000, Math.round(goals.steps_goal))),
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as FitnessSettings;
}

export async function regenerateFitnessSyncToken(
  userId: string
): Promise<FitnessSettings> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const nextToken = generateSecureHexToken(24);
  const { data, error } = await supabase
    .from('fitness_settings')
    .update({
      sync_token: nextToken,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as FitnessSettings;
}

export async function listRecentFitnessLogs(
  userId: string,
  limit = 21
): Promise<FitnessDailyLog[]> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const { data, error } = await supabase
    .from('fitness_daily_logs')
    .select('*')
    .eq('user_id', userId)
    .order('log_date', { ascending: false })
    .limit(limit);

  if (error) {
    if (isMissingTableError(error)) {
      throw new FitnessSchemaMissingError();
    }
    throw new Error(error.message);
  }

  return (data ?? []) as FitnessDailyLog[];
}

export async function upsertManualFitnessLog(
  userId: string,
  input: FitnessManualLogInput
): Promise<FitnessDailyLog> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const now = new Date().toISOString();
  const payload = {
    user_id: userId,
    log_date: input.log_date,
    move_kcal: Math.max(0, Math.round(input.move_kcal)),
    exercise_min: Math.max(0, Math.round(input.exercise_min)),
    stand_hours: Math.max(0, Math.min(24, Math.round(input.stand_hours))),
    steps: Math.max(0, Math.round(input.steps)),
    workout_notes: input.workout_notes?.trim() || null,
    source: 'manual' as const,
    synced_at: now,
    updated_at: now,
  };

  const { data, error } = await supabase
    .from('fitness_daily_logs')
    .upsert(payload, { onConflict: 'user_id,log_date' })
    .select('*')
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      throw new FitnessSchemaMissingError();
    }
    throw new Error(error.message);
  }

  return data as FitnessDailyLog;
}
