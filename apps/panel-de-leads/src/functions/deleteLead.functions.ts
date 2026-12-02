import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import {
  calendarClient,
  cleanupExpiredPaymentHolds,
  listPendingPaymentHolds,
} from '../../../evaluaci-n-de-ventas-por-whatsapp/src/lib/calendar';

export const deleteLead = signedInFn({
  method: 'POST',
  description: 'Elimina un lead del CRM',
})
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const lead = await zite.diagnosticosWhatsApp.findOne({ id: data.id });
    if (!lead) throw new Error('No se encontró el lead o ya fue eliminado.');
    const calendar = await calendarClient();
    await cleanupExpiredPaymentHolds(calendar);
    const holds = await listPendingPaymentHolds(calendar, data.id);
    if (holds.some((hold) => !hold.id)) {
      throw new Error('No se pudo identificar una pre-reserva pendiente; revisa Google Calendar antes de eliminar el lead.');
    }
    await Promise.all(holds.map((hold) =>
      calendar.events.delete({ calendarId: 'primary', eventId: hold.id!, sendUpdates: 'none' })
    ));
    await zite.diagnosticosWhatsApp.delete({ id: data.id });
    return { success: true };
  });
