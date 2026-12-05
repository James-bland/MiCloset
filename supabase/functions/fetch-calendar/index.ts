// Supabase Edge Function endurecida: fetch-calendar
// - Exige sesión autenticada válida (JWT verificado contra Supabase Auth).
// - Permite únicamente dominios legítimos de calendario (Google, iCloud, Outlook, etc.).
// - Limita tamaño máximo de respuesta para evitar abuso.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_CALENDAR_HOSTS = [
  'calendar.google.com',
  'outlook.live.com',
  'outlook.office365.com',
  'p01-caldav.icloud.com',
];

function isAllowedCalendarHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (ALLOWED_CALENDAR_HOSTS.includes(lower)) return true;
  if (/^p\d+-caldav\.icloud\.com$/.test(lower)) return true;
  if (lower.endsWith('.icloud.com')) return true;
  if (lower.endsWith('.google.com') && lower.includes('calendar')) return true;
  if (lower.endsWith('.office365.com') || lower.endsWith('.live.com')) return true;
  return false;
}

const MAX_ICS_BYTES = 2 * 1024 * 1024; // 2 MB máximo

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    // 1. Verificar JWT de usuario autenticado
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Acceso denegado: inicia sesión primero.' }),
        {
          status: 401,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: authError } = await authClient.auth.getUser();
    if (authError || !userData?.user) {
      return new Response(
        JSON.stringify({ error: 'Sesión inválida o expirada.' }),
        {
          status: 401,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    // 2. Validar URL y lista blanca de proveedores de calendario
    const body = (await req.json()) as { url?: string };
    const rawUrl = (body?.url ?? '').trim();

    if (!rawUrl) {
      return new Response(JSON.stringify({ error: 'Falta el parámetro url.' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }

    const normalized = rawUrl.replace(/^webcal:\/\//i, 'https://');
    let parsed: URL;
    try {
      parsed = new URL(normalized);
    } catch {
      return new Response(
        JSON.stringify({ error: 'La URL del calendario no es válida.' }),
        {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    if (parsed.protocol !== 'https:' || !isAllowedCalendarHost(parsed.hostname)) {
      return new Response(
        JSON.stringify({
          error:
            'Solo se permiten enlaces HTTPS de calendarios autorizados (Google Calendar, Apple iCloud u Outlook).',
        }),
        {
          status: 403,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    // 3. Descargar archivo .ics con límite de tamaño
    const upstream = await fetch(parsed.toString(), {
      headers: {
        Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.8',
      },
      redirect: 'follow',
    });

    if (!upstream.ok) {
      return new Response(
        JSON.stringify({
          error: `El servidor de calendario devolvió HTTP ${upstream.status}.`,
        }),
        {
          status: 502,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const icsText = await upstream.text();
    if (icsText.length > MAX_ICS_BYTES) {
      return new Response(
        JSON.stringify({ error: 'El calendario excede el tamaño permitido.' }),
        {
          status: 413,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    if (!icsText.includes('BEGIN:VCALENDAR')) {
      return new Response(
        JSON.stringify({
          error: 'El enlace no devolvió un calendario .ics válido.',
        }),
        {
          status: 422,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(JSON.stringify({ ics: icsText }), {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Error interno leyendo calendario.';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  }
});
