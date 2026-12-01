import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';

export default createEndpoint({
  description: 'Agrega una nota o actividad a un lead',
  inputSchema: z.object({ leadId: z.string(), tipo: z.string().max(50), nota: z.string().min(1).max(5000) }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input, context }) => {
    await zite.actividadLeads.create({
      record: { lead: [input.leadId], tipo: input.tipo, nota: input.nota },
    });
    return { success: true };
  },
});
