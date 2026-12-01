const ZOOM_API = 'https://api.zoom.us/v2';

async function getZoomAccessToken() {
  const accountId = process.env.ZITE_ZOOM_ACCOUNT_ID?.trim();
  const clientId = process.env.ZITE_ZOOM_CLIENT_ID?.trim();
  const clientSecret = process.env.ZITE_ZOOM_CLIENT_SECRET?.trim();
  const hostEmail = process.env.ZITE_ZOOM_HOST_EMAIL?.trim();
  if (!accountId || !clientId || !clientSecret || !hostEmail) {
    const missing = [
      !accountId && 'ZITE_ZOOM_ACCOUNT_ID',
      !clientId && 'ZITE_ZOOM_CLIENT_ID',
      !clientSecret && 'ZITE_ZOOM_CLIENT_SECRET',
      !hostEmail && 'ZITE_ZOOM_HOST_EMAIL',
    ].filter((name): name is string => Boolean(name));
    throw new Error(`Configura estos secretos de Zoom en Zite: ${missing.join(', ')}.`);
  }

  const response = await fetch('https://zoom.us/oauth/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'account_credentials',
      account_id: accountId,
    }),
  });

  if (!response.ok) {
    throw new Error(`Zoom rechazó la autorización (HTTP ${response.status}). Revisa las credenciales y permisos de la app Server-to-Server.`);
  }

  const token = await response.json() as { access_token?: unknown };
  if (typeof token.access_token !== 'string' || !token.access_token) {
    throw new Error('Zoom no devolvió un token de acceso válido.');
  }

  return { accessToken: token.access_token, hostEmail };
}

export async function createZoomMeeting(startTime: string, timeZone: string, duration: number) {
  const { accessToken, hostEmail } = await getZoomAccessToken();
  const response = await fetch(`${ZOOM_API}/users/${encodeURIComponent(hostEmail)}/meetings`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      topic: 'Diagnóstico comercial por WhatsApp',
      type: 2,
      start_time: startTime,
      duration,
      timezone: timeZone,
      settings: {
        join_before_host: false,
        waiting_room: true,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Zoom no pudo crear la reunión (HTTP ${response.status}). Revisa que la app tenga permiso para crear reuniones.`);
  }

  const meeting = await response.json() as { id?: unknown; join_url?: unknown };
  if ((typeof meeting.id !== 'string' && typeof meeting.id !== 'number') || typeof meeting.join_url !== 'string') {
    throw new Error('Zoom no devolvió los datos necesarios para crear la reunión.');
  }

  const joinUrl = new URL(meeting.join_url);
  if (joinUrl.protocol !== 'https:' || (joinUrl.hostname !== 'zoom.us' && !joinUrl.hostname.endsWith('.zoom.us'))) {
    throw new Error('Zoom devolvió un enlace de reunión no válido.');
  }

  return { id: String(meeting.id), joinUrl: joinUrl.toString() };
}

export async function deleteZoomMeeting(meetingId: string) {
  const { accessToken } = await getZoomAccessToken();
  const response = await fetch(`${ZOOM_API}/meetings/${encodeURIComponent(meetingId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok && response.status !== 404) {
    throw new Error(`Zoom no pudo cancelar la reunión creada durante una reserva fallida (HTTP ${response.status}).`);
  }
}
