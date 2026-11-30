import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';

export default createEndpoint({
  description: 'Guarda las respuestas del diagnóstico de ventas por WhatsApp',
  inputSchema: z.object({
    vendePorWhatsApp: z.string().max(100),
    tipoDeWhatsApp: z.string().max(100),
    comoMuestraProductos: z.string().max(100),
    gestionDeConversaciones: z.string().max(100),
    inversionEnPublicidad: z.string().max(100),
    disposicionAInvertir: z.string().max(100),
  }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input }) => {
    await zite.diagnosticosWhatsApp.create({ record: input });
    return { success: true };
  },
});
