import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';

export default createEndpoint({
  description: 'Marca un lead como contactado o no contactado',
  inputSchema: z.object({ id: z.string(), contactado: z.boolean() }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input }) => {
    await zite.diagnosticosWhatsApp.update({ id: input.id, record: { contactado: input.contactado } });
    return { success: true };
  },
});
