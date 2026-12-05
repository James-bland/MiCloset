// Supabase Edge Function: sync-fitness
// Recibe métricas de Apple Salud desde Atajos de iOS (iOS Shortcuts) o webhooks
// y las guarda en `fitness_daily_logs` para el usuario dueño del `sync_token`.
//
// IMPORTANTE al desplegar en Supabase:
// Desactivar "Verify JWT with legacy secret" / Enforce JWT Verification en esta
// función, ya que Apple Shortcuts autentica mediante el token secreto personal
// `x-sync-token` (48 caracteres hex únicos por usuario).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-sync-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/**
 * Convierte valores provenientes de Atajos de Apple a entero >= 0.
 * Soporta:
 * - Números directos: 420, 420.7
 * - Strings con coma decimal en español: "420,5"
 * - Múltiples muestras separadas por saltos de línea (típico de "Buscar muestras de Salud"):
 *   "12.5\n45\n18.2" -> las suma automáticamente (= 76)
 * - Arrays de números o strings: [12, 30, 5] -> 47
 */
function parseMetricNumber(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return undefined;
    return Math.max(0, Math.round(raw));
  }

  if (Array.isArray(raw)) {
    let total = 0;
    let found = false;
    for (const item of raw) {
      const val = parseMetricNumber(item);
      if (val !== undefined) {
        total += val;
        found = true;
      }
    }
    return found ? Math.max(0, Math.round(total)) : undefined;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;

    // Si Atajos mandó varias líneas (lista de muestras de Salud), sumamos cada valor
    const lines = trimmed
      .split(/[\r\n]+/)
      .map((line) => line.trim())
      .filter(Boolean);

    let total = 0;
    let found = false;

    for (const line of lines) {
      // Quitar texto de unidades como "kcal", "min", "pasos", "h"
      const match = line.match(/-?\d[\d.,]*/);
      if (!match) continue;
      let numStr = match[0];

      // Manejar separador de miles vs coma decimal
      if (numStr.includes(',') && numStr.includes('.')) {
        // Ej: "1,234.5" -> quitar comas; "1.234,5" -> quitar puntos y coma->punto
        if (numStr.lastIndexOf(',') > numStr.lastIndexOf('.')) {
          numStr = numStr.replace(/\./g, '').replace(',', '.');
        } else {
          numStr = numStr.replace(/,/g, '');
        }
      } else if (numStr.includes(',')) {
        const parts = numStr.split(',');
        // Si tiene exactamente 3 dígitos después de la coma y más de 1 parte, puede ser miles ("8,450")
        if (parts.length === 2 && parts[1].length === 3 && parts[0].length >= 1) {
          numStr = parts.join('');
        } else {
          numStr = numStr.replace(',', '.');
        }
      }

      const parsed = Number.parseFloat(numStr);
      if (Number.isFinite(parsed)) {
        total += parsed;
        found = true;
      }
    }

    return found ? Math.max(0, Math.round(total)) : undefined;
  }

  return undefined;
}

/**
 * Para "Horas de pie" (Stand Hours): si Atajos devuelve una lista de muestras
 * (ej. "De pie\nDe pie\nDe pie" o "1\n1\n1"), contamos las muestras o sumamos.
 */
function parseStandHours(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;

    const numeric = parseMetricNumber(trimmed);
    if (numeric !== undefined) {
      return Math.min(24, Math.max(0, numeric));
    }

    // Si Atajos mandó líneas de texto tipo "De pie" / "Stood"
    const lines = trimmed
      .split(/[\r\n]+/)
      .map((l) => l.trim().toLowerCase())
      .filter(Boolean);
    const stoodLines = lines.filter(
      (l) => !l.includes('inactiv') && !l.includes('idle')
    );
    return Math.min(24, stoodLines.length);
  }

  const val = parseMetricNumber(raw);
  return val !== undefined ? Math.min(24, Math.max(0, val)) : undefined;
}

function getLocalDateIso(timeZone = 'America/Mexico_City'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback UTC
  }
  return new Date().toISOString().slice(0, 10);
}

function normalizeDate(raw: unknown, timeZone?: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
  }
  return getLocalDateIso(timeZone);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Método no permitido' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Configuración interna de Supabase incompleta' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    // Extraer token secreto desde header x-sync-token, Authorization Bearer o body.token
    const headerToken = req.headers.get('x-sync-token')?.trim();
    const authHeader = req.headers.get('authorization')?.trim();
    const bearerToken = authHeader?.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : undefined;
    const bodyToken =
      typeof body.token === 'string' ? body.token.trim() : undefined;

    const syncToken = headerToken || bodyToken || bearerToken;

    if (!syncToken || syncToken.length < 24) {
      return new Response(
        JSON.stringify({
          error: 'Token de sincronización faltante o inválido (x-sync-token)',
        }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    // Buscar usuario dueño del sync_token
    const { data: settingsRow, error: settingsError } = await adminClient
      .from('fitness_settings')
      .select('user_id')
      .eq('sync_token', syncToken)
      .maybeSingle();

    if (settingsError) {
      return new Response(
        JSON.stringify({
          error: 'Error al validar el token en base de datos',
          detail: settingsError.message,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    if (!settingsRow) {
      return new Response(
        JSON.stringify({ error: 'Token no reconocido en MiHub' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const userId = settingsRow.user_id as string;
    const tz =
      typeof body.timezone === 'string' && body.timezone.trim()
        ? body.timezone.trim()
        : 'America/Mexico_City';

    const logDate = normalizeDate(
      body.date ?? body.log_date ?? body.fecha,
      tz
    );

    // Leer valores previos del día para no sobreescribir con 0 un campo omitido
    const { data: existing } = await adminClient
      .from('fitness_daily_logs')
      .select('move_kcal, exercise_min, stand_hours, steps, workout_notes')
      .eq('user_id', userId)
      .eq('log_date', logDate)
      .maybeSingle();

    const parsedMove = parseMetricNumber(
      body.move_kcal ?? body.move ?? body.moverse ?? body.calorias
    );
    const parsedExercise = parseMetricNumber(
      body.exercise_min ?? body.exercise ?? body.ejercicio
    );
    const parsedStand = parseStandHours(
      body.stand_hours ?? body.stand ?? body.pararse ?? body.de_pie
    );
    const parsedSteps = parseMetricNumber(body.steps ?? body.pasos);

    const rawNotes = body.workout_notes ?? body.notes ?? body.notas;
    const notes =
      typeof rawNotes === 'string' && rawNotes.trim()
        ? rawNotes.trim().slice(0, 400)
        : (existing?.workout_notes ?? null);

    const payload = {
      user_id: userId,
      log_date: logDate,
      move_kcal: parsedMove ?? existing?.move_kcal ?? 0,
      exercise_min: parsedExercise ?? existing?.exercise_min ?? 0,
      stand_hours: parsedStand ?? existing?.stand_hours ?? 0,
      steps: parsedSteps ?? existing?.steps ?? 0,
      workout_notes: notes,
      source: body.source === 'webhook' ? 'webhook' : 'apple_shortcut',
      synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: saved, error: upsertError } = await adminClient
      .from('fitness_daily_logs')
      .upsert(payload, { onConflict: 'user_id,log_date' })
      .select('log_date, move_kcal, exercise_min, stand_hours, steps, synced_at')
      .single();

    if (upsertError) {
      return new Response(
        JSON.stringify({
          error: 'No se pudo guardar la actividad diaria',
          detail: upsertError.message,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(JSON.stringify({ ok: true, data: saved }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : 'Error inesperado',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
