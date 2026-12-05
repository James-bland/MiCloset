import { getSupabaseClient } from '../lib/supabase';

export type MissionCategory = 'cuarto' | 'gym' | 'redes' | 'general';

export interface HubMission {
  id: string;
  user_id: string;
  title: string;
  category: MissionCategory;
  duration_min: number;
  is_focus: boolean;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateMissionInput {
  title: string;
  category: MissionCategory;
  duration_min: number;
  is_focus?: boolean;
}

export class HubSchemaMissingError extends Error {
  constructor() {
    super(
      'Faltan las tablas hub_settings y hub_missions en Supabase. Ejecuta 005_hub_sync_and_missions.sql en SQL Editor.'
    );
    this.name = 'HubSchemaMissingError';
  }
}

export function isMissingHubTableError(
  error: { code?: string; message?: string } | null
): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    (msg.includes('hub_missions') && msg.includes('does not exist')) ||
    (msg.includes('hub_settings') && msg.includes('does not exist'))
  );
}

export async function listHubMissions(userId: string): Promise<HubMission[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('hub_missions')
    .select('*')
    .eq('user_id', userId)
    .order('completed', { ascending: true })
    .order('is_focus', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingHubTableError(error)) {
      throw new HubSchemaMissingError();
    }
    throw new Error(error.message);
  }

  return (data ?? []) as HubMission[];
}

export async function createHubMission(
  userId: string,
  input: CreateMissionInput
): Promise<HubMission> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const trimmed = input.title.trim().slice(0, 120);
  if (!trimmed) {
    throw new Error('Escribe el título de la mini tarea.');
  }

  if (input.is_focus) {
    await supabase
      .from('hub_missions')
      .update({ is_focus: false })
      .eq('user_id', userId)
      .eq('is_focus', true);
  }

  const { data, error } = await supabase
    .from('hub_missions')
    .insert({
      user_id: userId,
      title: trimmed,
      category: input.category,
      duration_min: Math.max(5, Math.min(180, Math.round(input.duration_min))),
      is_focus: Boolean(input.is_focus),
      completed: false,
    })
    .select('*')
    .single();

  if (error) {
    if (isMissingHubTableError(error)) {
      throw new HubSchemaMissingError();
    }
    throw new Error(error.message);
  }

  return data as HubMission;
}

export async function toggleHubMissionCompleted(
  userId: string,
  missionId: string,
  completed: boolean
): Promise<HubMission> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('hub_missions')
    .update({
      completed,
      completed_at: completed ? now : null,
      is_focus: completed ? false : undefined,
      updated_at: now,
    })
    .eq('user_id', userId)
    .eq('id', missionId)
    .select('*')
    .single();

  if (error) {
    if (isMissingHubTableError(error)) {
      throw new HubSchemaMissingError();
    }
    throw new Error(error.message);
  }

  return data as HubMission;
}

export async function setHubMissionFocus(
  userId: string,
  missionId: string,
  focus: boolean
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase no está configurado.');
  }

  const now = new Date().toISOString();
  if (focus) {
    await supabase
      .from('hub_missions')
      .update({ is_focus: false, updated_at: now })
      .eq('user_id', userId)
      .eq('is_focus', true);
  }

  const { error } = await supabase
    .from('hub_missions')
    .update({ is_focus: focus, updated_at: now })
    .eq('user_id', userId)
    .eq('id', missionId);

  if (error) {
    if (isMissingHubTableError(error)) {
      throw new HubSchemaMissingError();
    }
    throw new Error(error.message);
  }
}

export async function deleteHubMission(
  userId: string,
  missionId: string
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase
    .from('hub_missions')
    .delete()
    .eq('user_id', userId)
    .eq('id', missionId);

  if (error) {
    if (isMissingHubTableError(error)) {
      throw new HubSchemaMissingError();
    }
    throw new Error(error.message);
  }
}

export async function clearCompletedMissions(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase
    .from('hub_missions')
    .delete()
    .eq('user_id', userId)
    .eq('completed', true);

  if (error) {
    if (isMissingHubTableError(error)) {
      throw new HubSchemaMissingError();
    }
    throw new Error(error.message);
  }
}
