import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { calendarClient, cleanupExpiredPaymentHolds, listPendingPaymentHolds } from '../../../evaluaci-n-de-ventas-por-whatsapp/src/lib/calendar';

export const getPendingBooking = signedInFn({
  method: 'POST',
  description: 'Consulta una pre-reserva de pago pendiente para un lead',
})
  .validator(z.object({ leadId: z.string() }))
  .handler(async ({ data }) => {
    const lead = await zite.diagnosticosWhatsApp.findOne({ id: data.leadId });
    if (!lead) throw new Error('No se encontró el lead.');
    const cal = await calendarClient();
    await cleanupExpiredPaymentHolds(cal);
    const holds = await listPendingPaymentHolds(cal, data.leadId);
    if (holds.length > 1) throw new Error('Este lead tiene más de una pre-reserva activa; revisa Google Calendar antes de confirmar.');
    const event = holds[0];
    if (!event) return { hold: null };
    const start = event.start?.dateTime;
    const expiresAt = event.extendedProperties?.private?.holdExpiresAt;
    const paymentMethod = event.extendedProperties?.private?.paymentMethod;
    if (!start || !expiresAt || (paymentMethod !== 'transfer' && paymentMethod !== 'payphone')) {
      throw new Error('La pre-reserva tiene datos incompletos; revisa el evento en Google Calendar.');
    }
    return { hold: { start, expiresAt, paymentMethod } };
  });

export type GetPendingBookingOutputType = Awaited<ReturnType<typeof getPendingBooking>>;
