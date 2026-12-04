import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';

const lead = z.object({
  id: z.string(), numero: z.number().optional(), fecha: z.string().optional(),
  nombresCompletos: z.string().optional(), nombreNegocio: z.string().optional(), whatsApp: z.string().optional(), correo: z.string().optional(), ciudad: z.string().optional(),
  etapaDeCompra: z.number().optional(), califica: z.boolean().optional(), contactado: z.boolean().optional(),
  origen: z.string().optional(), citaAgendada: z.string().optional(),
  resumenDelLead: z.string().optional(), diagnosticoPersonalizado: z.string().optional(), conversacionDelChat: z.string().optional(),
  comentariosAdicionales: z.string().optional(),
  etapaCrm: z.string(), proximoSeguimiento: z.string().optional(), valorEstimado: z.number().optional(),
  vendePorWhatsApp: z.string().optional(), tipoDeWhatsApp: z.string().optional(), comoMuestraProductos: z.string().optional(),
  gestionDeConversaciones: z.string().optional(), inversionEnPublicidad: z.string().optional(), disposicionAInvertir: z.string().optional(),
});

export const listLeads = signedInFn({
  method: 'POST',
  description: 'Lista los leads del diagnóstico, más recientes primero',
})
  .validator(z.object({ offset: z.number().int().min(0).default(0) }))
  .handler(async ({ data: input }) => {
    const { records, hasMore } = await zite.diagnosticosWhatsApp.findAll({
      sort: [{ field: 'fecha', direction: 'desc' }], limit: 500, offset: input.offset ?? 0,
    });
    return { leads: records.map((r) => {
      const comments = r.comentariosAdicionales ?? '';
      const businessMatch = comments.match(/(?:^|\\n)Nombre del negocio:\\s*(.*)/i);
      return {
        ...r,
        nombreNegocio: businessMatch?.[1]?.trim() || undefined,
        contactado: !!r.contactado,
        etapaCrm: r.etapaCrm || (r.citaAgendada ? 'Auditoría agendada' : r.contactado ? 'Contactado' : 'Nuevo'),
      };
    }) as z.infer<typeof lead>[], hasMore };
  });

export type ListLeadsOutputType = Awaited<ReturnType<typeof listLeads>>;
