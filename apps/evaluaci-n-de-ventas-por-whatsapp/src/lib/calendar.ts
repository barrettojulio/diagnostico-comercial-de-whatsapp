import { google } from 'googleapis';
import { integrations } from 'zitejs/integrations';

export const SLOT_MIN = 30;
const START_H = 9, END_H = 18, DAYS = 10;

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

/** Free 30-min slots, Mon–Fri 9:00–18:00 in the owner's calendar timezone. */
export async function freeSlots() {
  const cal = await calendarClient();
  const tz = (await cal.settings.get({ setting: 'timezone' })).data.value || 'America/Guayaquil';
  const now = Date.now();
  const minStart = now + 3 * 3600_000;
  const end = now + (DAYS + 2) * 86400_000;
  const fb = await cal.freebusy.query({ requestBody: { timeMin: new Date(now).toISOString(), timeMax: new Date(end).toISOString(), items: [{ id: 'primary' }] } });
  const busy = (fb.data.calendars?.primary?.busy ?? []).map((b) => [Date.parse(b.start!), Date.parse(b.end!)]);
  const allSlots: string[] = [];
  const slots: string[] = [];
  for (let i = 0; i <= DAYS; i++) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' })
      .formatToParts(new Date(now + i * 86400_000));
    const g = (t: string) => parts.find((x) => x.type === t)!.value;
    if (g('weekday') === 'Sat' || g('weekday') === 'Sun') continue;
    for (let h = START_H; h < END_H; h++) for (const mm of [0, 30]) {
      const s = zoned(+g('year'), +g('month') - 1, +g('day'), h, mm, tz);
      const e = s + SLOT_MIN * 60_000;
      const iso = new Date(s).toISOString();
      allSlots.push(iso);
      if (s < minStart || busy.some(([bs, be]) => s < be && e > bs)) continue;
      slots.push(iso);
    }
  }
  return { slots: [...new Set(slots)], allSlots: [...new Set(allSlots)], cal, timeZone: tz };
}
