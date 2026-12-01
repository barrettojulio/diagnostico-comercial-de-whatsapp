import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { freeSlots, SLOT_MIN } from '../lib/calendar';

export default createEndpoint({
  description: 'Agenda una reunión de diagnóstico en Google Calendar para un lead calificado',
  inputSchema: z.object({ recordId: z.string(), start: z.string() }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input }) => {
    const rec = await zite.diagnosticosWhatsApp.findOne({ id: input.recordId });
    if (!rec || !rec.califica || !rec.correo) throw new Error('No se puede agendar para este registro.');
    if (rec.citaAgendada) throw new Error('Ya tienes una cita agendada.');
    const { slots, cal } = await freeSlots();
    const start = new Date(input.start).toISOString();
    if (!slots.includes(start)) throw new Error('Ese horario ya no está disponible. Elige otro.');
    const end = new Date(Date.parse(start) + SLOT_MIN * 60_000).toISOString();
    await cal.events.insert({
      calendarId: 'primary',
      sendUpdates: 'all',
      conferenceDataVersion: 1,
      requestBody: {
        summary: `Diagnóstico comercial – ${rec.nombresCompletos ?? rec.correo}`,
        description: `<b>WhatsApp:</b> ${rec.whatsApp ?? '—'}<br><b>Etapa:</b> ${rec.etapaDeCompra ?? '—'}/5<br><br><b>Resumen:</b><br>${(rec.resumenDelLead ?? '').replace(/</g, '&lt;').replace(/\n/g, '<br>')}`,
        start: { dateTime: start },
        end: { dateTime: end },
        attendees: [{ email: rec.correo, displayName: rec.nombresCompletos }],
        conferenceData: { createRequest: { requestId: `aud-${rec.id}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
      },
    });
    await zite.diagnosticosWhatsApp.update({ id: rec.id, record: { citaAgendada: start, etapaCrm: 'Reunión de diagnóstico agendada' } });
    return { success: true };
  },
});
