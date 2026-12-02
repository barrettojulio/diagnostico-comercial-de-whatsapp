import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { freeSlots, listPendingPaymentHolds, PAYMENT_HOLD_TYPE, SLOT_MIN } from '../lib/calendar';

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
    if (rec.citaAgendada) throw new Error('Ya tienes una cita agendada.');
    const { slots, cal } = await freeSlots();
    const activeHolds = await listPendingPaymentHolds(cal, rec.id);
    if (activeHolds.length > 0) throw new Error('Ya tienes una pre-reserva pendiente. Envía el comprobante por WhatsApp para confirmarla.');
    const start = new Date(input.start).toISOString();
    if (!slots.includes(start)) throw new Error('Ese horario ya no está disponible. Elige otro.');
    const end = new Date(Date.parse(start) + SLOT_MIN * 60_000).toISOString();
    const now = Date.now();
    const expiresAt = Math.min(now + 8 * 3600_000, Date.parse(start) - 30 * 60_000);
    const paymentMethodLabel = input.paymentMethod === 'transfer' ? 'transferencia o depósito' : 'tarjeta mediante PayPhone';
    let calendarEventId: string | undefined;
    try {
      const event = await cal.events.insert({
        calendarId: 'primary',
        sendUpdates: 'none',
        requestBody: {
          id: `0${Date.parse(start).toString(16)}`,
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
        },
      });
      calendarEventId = event.data.id ?? undefined;
    } catch (error) {
      if (isCalendarConflict(error)) {
        throw new Error('Ese horario acaba de ser pre-reservado. Elige otro.');
      }
      throw error;
    }
    if (!calendarEventId) throw new Error('Google Calendar no devolvió el identificador de la pre-reserva.');
    return { success: true, start, expiresAt: new Date(expiresAt).toISOString(), paymentMethod: input.paymentMethod };
  });
