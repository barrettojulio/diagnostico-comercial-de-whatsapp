import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';

export const updateLead = signedInFn({
  method: 'POST',
  description: 'Actualiza etapa, seguimiento, valor o estado de contacto de un lead',
})
  .validator(z.object({
    id: z.string(),
    etapaCrm: z.string().optional(),
    proximoSeguimiento: z.string().nullable().optional(),
    valorEstimado: z.number().nullable().optional(),
    contactado: z.boolean().optional(),
  }))
  .handler(async ({ data: input }) => {
    const { id, ...fields } = input;
    const record = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
    if (fields.etapaCrm && fields.etapaCrm !== 'Nuevo' && fields.etapaCrm !== 'Perdido') record.contactado = true;
    const before = fields.etapaCrm ? await zite.diagnosticosWhatsApp.findOne({ id }) : undefined;
    await zite.diagnosticosWhatsApp.update({ id, record });
    if (fields.etapaCrm && before?.etapaCrm !== fields.etapaCrm) {
      await zite.actividadLeads.create({ record: { lead: [id], tipo: 'Cambio de etapa', nota: `Movido a "${fields.etapaCrm}"` } });
    }
    return { success: true };
  });
