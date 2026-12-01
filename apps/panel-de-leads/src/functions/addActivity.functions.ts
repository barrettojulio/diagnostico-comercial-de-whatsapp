import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';

export const addActivity = signedInFn({
  method: 'POST',
  description: 'Agrega una nota o actividad a un lead',
})
  .validator(z.object({ leadId: z.string(), tipo: z.string().max(50), nota: z.string().min(1).max(5000) }))
  .handler(async ({ data: input, context }) => {
    await zite.actividadLeads.create({
      record: { lead: [input.leadId], tipo: input.tipo, nota: input.nota },
    });
    return { success: true };
  });
