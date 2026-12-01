import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';

export default createEndpoint({
  description: 'Guarda las respuestas del diagnóstico de ventas por WhatsApp',
  inputSchema: z.object({
    vendePorWhatsApp: z.string().max(100),
    tipoDeWhatsApp: z.string().max(100).optional(),
    comoMuestraProductos: z.string().max(100).optional(),
    gestionDeConversaciones: z.string().max(100).optional(),
    inversionEnPublicidad: z.string().max(100).optional(),
    disposicionAInvertir: z.string().max(100).optional(),
    nombresCompletos: z.string().max(150).optional(),
    whatsApp: z.string().max(30).optional(),
    correo: z.string().max(150).optional(),
    ciudad: z.string().max(100).optional(),
    comentariosAdicionales: z.string().max(2000).optional(),
    etapaDeCompra: z.number().int().min(1).max(5).optional(),
    califica: z.boolean().optional(),
    conversacionDelChat: z.string().max(5000).optional(),
  }),
  outputSchema: z.object({ success: z.boolean() }),
  execute: async ({ input }) => {
    await zite.diagnosticosWhatsApp.create({ record: input });
    return { success: true };
  },
});
