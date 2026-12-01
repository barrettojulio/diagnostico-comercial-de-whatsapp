import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { freeSlots } from '../lib/calendar';

export default createEndpoint({
  description: 'Lista los horarios libres para agendar una reunión de diagnóstico',
  inputSchema: z.object({}),
  outputSchema: z.object({ slots: z.array(z.string()) }),
  execute: async () => {
    const { slots } = await freeSlots();
    return { slots };
  },
});
