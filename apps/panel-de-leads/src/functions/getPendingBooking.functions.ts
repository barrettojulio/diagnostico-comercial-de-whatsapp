import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import {
  calendarClient,
  cleanupExpiredPaymentHolds,
  getAppointmentSyncPatch,
  listConfirmedDiagnosisEvents,
  listPendingPaymentHolds,
} from '../../../evaluaci-n-de-ventas-por-whatsapp/src/lib/calendar';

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
    const confirmedEvents = await listConfirmedDiagnosisEvents(cal, lead.id, lead.citaAgendada);
    if (confirmedEvents.length > 1) {
      throw new Error('Este lead tiene más de una cita confirmada; revisa Google Calendar antes de continuar.');
    }
    const confirmedStart = confirmedEvents[0]?.start?.dateTime ?? null;
    const appointmentPatch = getAppointmentSyncPatch(lead, confirmedStart);
    if (appointmentPatch) {
      await zite.diagnosticosWhatsApp.update({ id: lead.id, record: appointmentPatch });
    }
    const holds = await listPendingPaymentHolds(cal, data.leadId);
    if (confirmedStart && holds.length > 0) {
      if (holds.some((hold) => !hold.id)) {
        throw new Error('No se pudo identificar una pre-reserva duplicada; revisa Google Calendar antes de continuar.');
      }
      await Promise.all(holds.map((hold) =>
        cal.events.delete({ calendarId: 'primary', eventId: hold.id!, sendUpdates: 'none' })
      ));
    }
    if (!confirmedStart && holds.length > 1) throw new Error('Este lead tiene más de una pre-reserva activa; revisa Google Calendar antes de confirmar.');
    const storedDate = lead.citaAgendada ? new Date(lead.citaAgendada).getTime() : NaN;
    const appointmentStart = confirmedStart ?? (
      appointmentPatch?.citaAgendada === null || !Number.isFinite(storedDate)
        ? null
        : new Date(storedDate).toISOString()
    );
    if (confirmedStart) {
      return { hold: null, appointmentStart, synchronized: !!appointmentPatch };
    }
    const event = holds[0];
    if (!event) return { hold: null, appointmentStart, synchronized: !!appointmentPatch };
    const start = event.start?.dateTime;
    const expiresAt = event.extendedProperties?.private?.holdExpiresAt;
    const paymentMethod = event.extendedProperties?.private?.paymentMethod;
    if (!start || !expiresAt || (paymentMethod !== 'transfer' && paymentMethod !== 'payphone')) {
      throw new Error('La pre-reserva tiene datos incompletos; revisa el evento en Google Calendar.');
    }
    return { hold: { start, expiresAt, paymentMethod }, appointmentStart, synchronized: !!appointmentPatch };
  });

export type GetPendingBookingOutputType = Awaited<ReturnType<typeof getPendingBooking>>;
