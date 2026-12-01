import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { freeSlots, SLOT_MIN } from '../lib/calendar';
import { createZoomMeeting, deleteZoomMeeting } from '../lib/zoom.server';

export const bookSlot = publicFn({
  method: 'POST',
  description: 'Agenda una reunión de diagnóstico en Google Calendar y Zoom para un lead calificado',
})
  .validator(z.object({ recordId: z.string(), start: z.string() }))
  .handler(async ({ data: input }) => {
    const rec = await zite.diagnosticosWhatsApp.findOne({ id: input.recordId });
    if (!rec || !rec.califica || !rec.correo) throw new Error('No se puede agendar para este registro.');
    if (rec.citaAgendada) throw new Error('Ya tienes una cita agendada.');
    const { slots, cal, timeZone } = await freeSlots();
    const start = new Date(input.start).toISOString();
    if (!slots.includes(start)) throw new Error('Ese horario ya no está disponible. Elige otro.');
    const end = new Date(Date.parse(start) + SLOT_MIN * 60_000).toISOString();
    const meeting = await createZoomMeeting(start, timeZone, SLOT_MIN);
    let calendarEventId: string | undefined;

    try {
      const event = await cal.events.insert({
        calendarId: 'primary',
        sendUpdates: 'all',
        requestBody: {
          summary: `Diagnóstico comercial – ${rec.nombresCompletos ?? rec.correo}`,
          description: [
            `WhatsApp: ${rec.whatsApp ?? '—'}`,
            `Etapa: ${rec.etapaDeCompra ?? '—'}/5`,
            '',
            'Resumen:',
            rec.resumenDelLead ?? '',
            '',
            `Reunión de Zoom: ${meeting.joinUrl}`,
          ].join('\n'),
          location: meeting.joinUrl,
          start: { dateTime: start },
          end: { dateTime: end },
          attendees: [{ email: rec.correo, displayName: rec.nombresCompletos }],
        },
      });
      calendarEventId = event.data.id ?? undefined;
      if (!calendarEventId) throw new Error('Google Calendar no devolvió el identificador de la cita.');
      await zite.diagnosticosWhatsApp.update({
        id: rec.id,
        record: { citaAgendada: start, etapaCrm: 'Reunión de diagnóstico agendada' },
      });
    } catch (error) {
      if (calendarEventId) {
        try {
          await cal.events.delete({ calendarId: 'primary', eventId: calendarEventId, sendUpdates: 'all' });
        } catch (cleanupError) {
          console.error('No se pudo cancelar el evento de Google Calendar tras fallar la reserva.', cleanupError);
        }
      }
      try {
        await deleteZoomMeeting(meeting.id);
      } catch (cleanupError) {
        console.error('No se pudo cancelar la reunión de Zoom tras fallar la reserva.', cleanupError);
      }
      throw error;
    }

    return { success: true, joinUrl: meeting.joinUrl };
  });
