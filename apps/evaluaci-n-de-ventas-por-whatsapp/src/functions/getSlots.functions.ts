import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { freeSlots } from '../lib/calendar';

export const getSlots = publicFn({
  method: 'POST',
  description: 'Lista los horarios libres para agendar una reunión de diagnóstico',
})
  .validator(z.object({}))
  .handler(async () => {
    const { slots, allSlots } = await freeSlots();
    return { slots, allSlots };
  });
