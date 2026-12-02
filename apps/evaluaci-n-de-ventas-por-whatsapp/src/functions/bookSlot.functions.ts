import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import {
  freeSlots,
  getAppointmentSyncPatch,
  listConfirmedDiagnosisEvents,
  listPendingPaymentHolds,
  addBusinessHours,
  PAYMENT_HOLD_TYPE,
  SLOT_MIN,
} from '../lib/calendar';

function isCalendarConflict(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  if ('code' in error && Number(error.code) === 409) return true;
  if (!('response' in error) || !error.response || typeof error.response !== 'object') return false;
  return 'status' in error.response && Number(error.response.status) === 409;
}

export const bookSlot = publicFn({
  method: 'POST',
  description: 'Retiene un horario de diagnóstico mientras se valida manualmente el pago',
})
  .validator(z.object({
    recordId: z.string(),
    start: z.string().datetime(),
    paymentMethod: z.enum(['transfer', 'payphone']),
  }))
  .handler(async ({ data: input }) => {
    const rec = await zite.diagnosticosWhatsApp.findOne({ id: input.recordId });
    if (!rec || !rec.califica || !rec.correo) throw new Error('No se puede agendar para este registro.');
    const { slots, cal, timeZone } = await freeSlots();
    const confirmedEvents = await listConfirmedDiagnosisEvents(cal, rec.id, rec.citaAgendada);
    if (confirmedEvents.length > 1) {
      throw new Error('Este lead tiene más de una cita confirmada; revisa Google Calendar y el CRM antes de agendar.');
    }
    const confirmedStart = confirmedEvents[0]?.start?.dateTime ?? null;
    const appointmentPatch = getAppointmentSyncPatch(rec, confirmedStart);
    if (appointmentPatch) {
      await zite.diagnosticosWhatsApp.update({ id: rec.id, record: appointmentPatch });
    }
    if (confirmedStart) throw new Error('Ya tienes una cita agendada.');
    if (
      rec.citaAgendada &&
      Date.parse(rec.citaAgendada) > Date.now() &&
      appointmentPatch?.citaAgendada !== null
    ) {
      throw new Error('Ya tienes una cita agendada.');
    }
    const activeHolds = await listPendingPaymentHolds(cal, rec.id);
    if (activeHolds.length > 0) throw new Error('Ya tienes una pre-reserva pendiente. Envía el comprobante por WhatsApp para confirmarla.');
    const start = new Date(input.start).toISOString();
    if (!slots.includes(start)) throw new Error('Ese horario ya no está disponible. Elige otro.');
    const end = new Date(Date.parse(start) + SLOT_MIN * 60_000).toISOString();
    const now = Date.now();
    const expiresAt = Math.min(addBusinessHours(now, 4, timeZone), Date.parse(start) - 30 * 60_000);
    const paymentMethodLabel = input.paymentMethod === 'transfer' ? 'transferencia o depósito' : 'tarjeta mediante PayPhone';
    let calendarEventId: string | undefined;
    const holdDetails = {
      summary: `Pre-reserva pendiente de pago – ${rec.nombresCompletos ?? rec.correo}`,
      description: [
        'Pre-reserva pendiente de validación manual del pago.',
        `Método elegido: ${paymentMethodLabel}.`,
        `WhatsApp: ${rec.whatsApp ?? '—'}`,
        `Vence: ${new Date(expiresAt).toISOString()}`,
      ].join('\n'),
      status: 'tentative',
      transparency: 'opaque',
      start: { dateTime: start },
      end: { dateTime: end },
      extendedProperties: {
        private: {
          bookingType: PAYMENT_HOLD_TYPE,
          leadId: rec.id,
          holdExpiresAt: new Date(expiresAt).toISOString(),
          paymentMethod: input.paymentMethod,
        },
      },
    };
    const baseEventId = `0${Date.parse(start).toString(16)}`;
    for (let generation = 0; generation < 100; generation++) {
      try {
        const event = await cal.events.insert({
          calendarId: 'primary',
          sendUpdates: 'none',
          requestBody: {
            ...holdDetails,
            id: generation === 0 ? baseEventId : `${baseEventId}${generation.toString(32)}`,
          },
        });
        calendarEventId = event.data.id ?? undefined;
        break;
      } catch (error) {
        if (!isCalendarConflict(error)) throw error;
        const refreshedSlots = (await freeSlots()).slots;
        if (!refreshedSlots.includes(start)) {
          throw new Error('Ese horario acaba de ser pre-reservado. Elige otro.');
        }
      }
    }
    if (!calendarEventId) {
      throw new Error('No pude renovar el identificador de la pre-reserva anterior. Actualiza la agenda e inténtalo de nuevo.');
    }
    return { success: true, start, expiresAt: new Date(expiresAt).toISOString(), paymentMethod: input.paymentMethod };
  });
