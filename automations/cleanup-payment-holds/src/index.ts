import { createAutomation } from 'zitejs/start';
import {
  calendarClient,
  cleanupExpiredPaymentHolds,
} from '../../../apps/evaluaci-n-de-ventas-por-whatsapp/src/lib/calendar';

export default createAutomation({
  description: 'Libera los horarios de diagnóstico cuando vence la pre-reserva de pago.',
  on: {
    type: 'schedule',
    frequency: 'minutely',
    timezone: 'UTC',
  },
  run: async () => {
    const calendar = await calendarClient();
    await cleanupExpiredPaymentHolds(calendar);
  },
});
