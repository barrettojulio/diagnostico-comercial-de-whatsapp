import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';

const lead = z.object({
  id: z.string(), numero: z.number().optional(), fecha: z.string().optional(),
  nombresCompletos: z.string().optional(), whatsApp: z.string().optional(), correo: z.string().optional(), ciudad: z.string().optional(),
  etapaDeCompra: z.number().optional(), califica: z.boolean().optional(), contactado: z.boolean().optional(),
  origen: z.string().optional(), citaAgendada: z.string().optional(),
  resumenDelLead: z.string().optional(), diagnosticoPersonalizado: z.string().optional(), conversacionDelChat: z.string().optional(),
  comentariosAdicionales: z.string().optional(),
  etapaCrm: z.string(), proximoSeguimiento: z.string().optional(), valorEstimado: z.number().optional(),
  vendePorWhatsApp: z.string().optional(), tipoDeWhatsApp: z.string().optional(), comoMuestraProductos: z.string().optional(),
  gestionDeConversaciones: z.string().optional(), inversionEnPublicidad: z.string().optional(), disposicionAInvertir: z.string().optional(),
});

export default createEndpoint({
  description: 'Lista los leads del diagnóstico, más recientes primero',
  inputSchema: z.object({ offset: z.number().int().min(0).default(0) }),
  outputSchema: z.object({ leads: z.array(lead), hasMore: z.boolean() }),
  execute: async ({ input }) => {
    const { records, hasMore } = await zite.diagnosticosWhatsApp.findAll({
      sort: [{ field: 'fecha', direction: 'desc' }], limit: 500, offset: input.offset ?? 0,
    });
    return { leads: records.map((r) => ({ ...r, contactado: !!r.contactado, etapaCrm: r.etapaCrm || (r.citaAgendada ? 'Auditoría agendada' : r.contactado ? 'Contactado' : 'Nuevo') })) as z.infer<typeof lead>[], hasMore };
  },
});
