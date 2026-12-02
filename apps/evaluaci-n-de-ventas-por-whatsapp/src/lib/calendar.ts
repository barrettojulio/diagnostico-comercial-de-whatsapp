import { google } from 'googleapis';
import type { calendar_v3 } from 'googleapis';
import { integrations } from 'zitejs/integrations';

export const SLOT_MIN = 45;
export const BUFFER_MIN = 15;
const START_H = 9, END_H = 18, DAYS = 15;
const MIDDAY_BREAK_HOUR = 13;
const WORKING_HOURS = [[START_H, MIDDAY_BREAK_HOUR], [MIDDAY_BREAK_HOUR + 1, END_H]] as const;
export const PAYMENT_HOLD_TYPE = 'ecoss-payment-hold';
export const CONFIRMED_DIAGNOSIS_TYPE = 'ecoss-confirmed-diagnosis';
const HOLD_LOOKAHEAD_MS = (DAYS + 2) * 86400_000;

export async function calendarClient() {
  const { accessToken } = await integrations.get('googleCalendar');
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.calendar({ version: 'v3', auth });
}

function tzOffsetMs(ts: number, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ts;
}

function zoned(y: number, m: number, d: number, h: number, min: number, tz: string) {
  const guess = Date.UTC(y, m, d, h, min);
  return guess - tzOffsetMs(guess, tz);
}

export function addBusinessHours(startTime: number, hours: number, tz: string) {
  if (!Number.isFinite(startTime) || !Number.isFinite(hours) || hours <= 0) {
    throw new Error('Necesito una hora de inicio y una duración válidas.');
  }

  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(startTime));
  const part = (type: string) => Number(dateParts.find((item) => item.type === type)?.value);
  const year = part('year');
  const month = part('month');
  const day = part('day');
  let remaining = hours * 3600_000;
  let cursor = startTime;

  for (let dayOffset = 0; dayOffset < 14 && remaining > 0; dayOffset++) {
    const localDate = new Date(Date.UTC(year, month - 1, day + dayOffset));
    const weekday = localDate.getUTCDay();
    if (weekday === 0 || weekday === 6) continue;

    for (const [startHour, endHour] of WORKING_HOURS) {
      const intervalStart = zoned(localDate.getUTCFullYear(), localDate.getUTCMonth(), localDate.getUTCDate(), startHour, 0, tz);
      const intervalEnd = zoned(localDate.getUTCFullYear(), localDate.getUTCMonth(), localDate.getUTCDate(), endHour, 0, tz);
      const segmentStart = Math.max(cursor, intervalStart);
      const available = intervalEnd - segmentStart;
      if (available <= 0) continue;
      if (remaining <= available) return segmentStart + remaining;
      remaining -= available;
      cursor = intervalEnd;
    }
  }

  throw new Error('No pude calcular el vencimiento dentro del horario laboral.');
}

async function listPaymentHoldEvents(cal: calendar_v3.Calendar, leadId?: string, now = Date.now()) {
  const events: calendar_v3.Schema$Event[] = [];
  let pageToken: string | undefined;
  do {
    const response = await cal.events.list({
      calendarId: 'primary',
      timeMin: new Date(now).toISOString(),
      timeMax: new Date(now + HOLD_LOOKAHEAD_MS).toISOString(),
      singleEvents: true,
      showDeleted: false,
      maxResults: 2500,
      privateExtendedProperty: [
        `bookingType=${PAYMENT_HOLD_TYPE}`,
        ...(leadId ? [`leadId=${leadId}`] : []),
      ],
      pageToken,
    });
    events.push(...(response.data.items ?? []));
    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);
  return events.filter((event) => event.status !== 'cancelled');
}

export async function listPendingPaymentHolds(cal: calendar_v3.Calendar, leadId: string, now = Date.now()) {
  const events = await listPaymentHoldEvents(cal, leadId, now);
  return events.filter((event) => {
    const expiresAt = Date.parse(event.extendedProperties?.private?.holdExpiresAt ?? '');
    return Number.isFinite(expiresAt) && expiresAt > now;
  });
}

export async function listConfirmedDiagnosisEvents(
  cal: calendar_v3.Calendar,
  leadId: string,
  expectedStart?: string | Date | null,
  now = Date.now(),
) {
  const events: calendar_v3.Schema$Event[] = [];
  let pageToken: string | undefined;
  const expectedTime = expectedStart ? new Date(expectedStart).getTime() : NaN;
  const timeMin = Number.isFinite(expectedTime) ? Math.min(now - 86400_000, expectedTime - 86400_000) : now - 86400_000;
  const timeMax = Number.isFinite(expectedTime) ? Math.max(now + HOLD_LOOKAHEAD_MS, expectedTime + 86400_000) : now + HOLD_LOOKAHEAD_MS;
  do {
    const response = await cal.events.list({
      calendarId: 'primary',
      timeMin: new Date(timeMin).toISOString(),
      timeMax: new Date(timeMax).toISOString(),
      singleEvents: true,
      showDeleted: false,
      maxResults: 2500,
      privateExtendedProperty: [
        `bookingType=${CONFIRMED_DIAGNOSIS_TYPE}`,
        `leadId=${leadId}`,
      ],
      pageToken,
    });
    events.push(...(response.data.items ?? []));
    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);
  return events.filter((event) =>
    event.status === 'confirmed' && !!event.start?.dateTime
  );
}

export async function listLeadBookingEvents(cal: calendar_v3.Calendar, leadId: string) {
  const events: calendar_v3.Schema$Event[] = [];
  let pageToken: string | undefined;
  do {
    const response = await cal.events.list({
      calendarId: 'primary',
      singleEvents: true,
      showDeleted: false,
      maxResults: 2500,
      privateExtendedProperty: [`leadId=${leadId}`],
      pageToken,
    });
    events.push(...(response.data.items ?? []));
    pageToken = response.data.nextPageToken ?? undefined;
  } while (pageToken);
  return events.filter((event) => {
    const bookingType = event.extendedProperties?.private?.bookingType;
    return bookingType === PAYMENT_HOLD_TYPE || bookingType === CONFIRMED_DIAGNOSIS_TYPE;
  });
}

export type AppointmentSyncRecord = {
  citaAgendada?: string | Date | null;
  etapaCrm?: string | null;
  contactado?: boolean | string | null;
};

export function getAppointmentSyncPatch(
  lead: AppointmentSyncRecord,
  confirmedStart: string | null,
  now = Date.now(),
) {
  const patch: { citaAgendada?: string | null; etapaCrm?: string } = {};
  const storedDate = lead.citaAgendada instanceof Date
    ? lead.citaAgendada
    : lead.citaAgendada ? new Date(lead.citaAgendada) : null;
  const storedStart = storedDate?.getTime() ?? NaN;

  if (confirmedStart) {
    const normalizedStart = new Date(confirmedStart).toISOString();
    if (storedStart !== Date.parse(normalizedStart)) patch.citaAgendada = normalizedStart;
    if (!['Auditoría agendada', 'Propuesta', 'Ganado', 'Perdido'].includes(lead.etapaCrm ?? '')) {
      patch.etapaCrm = 'Auditoría agendada';
    }
  } else if (
    Number.isFinite(storedStart) &&
    storedStart > now
  ) {
    patch.citaAgendada = null;
    if (lead.etapaCrm === 'Auditoría agendada') {
      patch.etapaCrm = lead.contactado ? 'Contactado' : 'Nuevo';
    }
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

async function listAllPendingPaymentHolds(cal: calendar_v3.Calendar, now: number) {
  const events = await listPaymentHoldEvents(cal, undefined, now);
  return events.filter((event) => {
    const expiresAt = Date.parse(event.extendedProperties?.private?.holdExpiresAt ?? '');
    return Number.isFinite(expiresAt) && expiresAt > now;
  });
}

export async function cleanupExpiredPaymentHolds(cal: calendar_v3.Calendar, now = Date.now()) {
  const events = await listPaymentHoldEvents(cal, undefined, now);
  const expired = events.filter((event) => {
    const expiresAt = Date.parse(event.extendedProperties?.private?.holdExpiresAt ?? '');
    return Number.isFinite(expiresAt) && expiresAt <= now && event.id;
  });
  await Promise.all(expired.map((event) =>
    cal.events.delete({ calendarId: 'primary', eventId: event.id!, sendUpdates: 'none' })
  ));
}

/** Free 45-min weekday slots, 9:00–13:00 and 14:00–18:00, with 4h notice. */
export async function freeSlots() {
  const cal = await calendarClient();
  const tz = (await cal.settings.get({ setting: 'timezone' })).data.value || 'America/Guayaquil';
  const now = Date.now();
  await cleanupExpiredPaymentHolds(cal, now);
  const minStart = now + 4 * 3600_000;
  const end = now + (DAYS + 2) * 86400_000;
  const fb = await cal.freebusy.query({ requestBody: { timeMin: new Date(now).toISOString(), timeMax: new Date(end).toISOString(), items: [{ id: 'primary' }] } });
  const primaryCalendar = fb.data.calendars?.primary;
  if (!primaryCalendar || primaryCalendar.errors?.length) {
    throw new Error('No pude consultar la disponibilidad de Google Calendar.');
  }
  const calendarBusy = (primaryCalendar.busy ?? []).map((busy) => {
    const start = Date.parse(busy.start ?? '');
    const finish = Date.parse(busy.end ?? '');
    if (!Number.isFinite(start) || !Number.isFinite(finish) || finish <= start) {
      throw new Error('Google Calendar devolvió un bloqueo de horario no válido.');
    }
    return [start, finish];
  });
  const holds = await listAllPendingPaymentHolds(cal, now);
  const holdBusy = holds.flatMap((event) => {
    const start = event.start?.dateTime ? Date.parse(event.start.dateTime) : NaN;
    const finish = event.end?.dateTime ? Date.parse(event.end.dateTime) : NaN;
    return Number.isFinite(start) && Number.isFinite(finish) ? [[start, finish]] : [];
  });
  const busy = [...calendarBusy, ...holdBusy];
  const bufferedBusy = busy.map(([start, finish]) => [start - BUFFER_MIN * 60_000, finish + BUFFER_MIN * 60_000]);
  const allSlots: string[] = [];
  const slots: string[] = [];
  for (let i = 0; i < DAYS; i++) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
      .formatToParts(new Date(now + i * 86400_000));
    const g = (t: string) => parts.find((x) => x.type === t)!.value;
    if (g('weekday') === 'Sat' || g('weekday') === 'Sun') continue;
    for (let minute = START_H * 60; minute + SLOT_MIN <= END_H * 60; minute += SLOT_MIN + BUFFER_MIN) {
      const h = Math.floor(minute / 60);
      if (h === MIDDAY_BREAK_HOUR) continue;
      const mm = minute % 60;
      const s = zoned(+g('year'), +g('month') - 1, +g('day'), h, mm, tz);
      const e = s + SLOT_MIN * 60_000;
      const iso = new Date(s).toISOString();
      allSlots.push(iso);
      if (s < minStart || bufferedBusy.some(([bs, be]) => s < be && e > bs)) continue;
      slots.push(iso);
    }
  }
  return { slots: [...new Set(slots)], allSlots: [...new Set(allSlots)], cal, timeZone: tz };
}
