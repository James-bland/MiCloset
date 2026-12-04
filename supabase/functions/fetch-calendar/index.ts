// Supabase Edge Function: fetch-calendar
// Descarga de forma privada y sin bloqueos CORS archivos .ics / webcal://
// (Google Calendar, Apple iCloud Calendar, Outlook, etc.) para MiCloset Panel iPad.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0'
  ) {
    return true;
  }
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lower)) {
    return true;
  }
  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const body = (await req.json()) as { url?: string };
    const rawUrl = (body?.url ?? '').trim();

    if (!rawUrl) {
      return new Response(
        JSON.stringify({ error: 'Falta el parámetro url.' }),
        {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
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

    if (parsed.protocol !== 'https:' || isPrivateOrBlockedHost(parsed.hostname)) {
      return new Response(
        JSON.stringify({ error: 'Solo se permiten enlaces HTTPS públicos de calendario.' }),
        {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const upstream = await fetch(parsed.toString(), {
      headers: {
        Accept: 'text/calendar, text/plain;q=0.9, */*;q=0.8',
        'User-Agent': 'MiCloset-CalendarSync/1.0',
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
