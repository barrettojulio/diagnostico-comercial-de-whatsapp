import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';

export const listActivity = signedInFn({
  method: 'GET',
  description: 'Lista el historial de actividad de un lead',
})
  .validator(z.object({ leadId: z.string() }))
  .handler(async ({ data: input }) => {
    const { rows } = await zite.sql({
      query: `SELECT a."id", a."nota", a."tipo", a."fecha", COALESCE(u."name", u."email", '') AS autor
        FROM "ActividadLeads" a
        JOIN "ActividadLeadsDiagnosticosWhatsApp" l ON l."actividadLeadsId" = a.id
        LEFT JOIN "ziteUsers" u ON u.id = a.created_by
        WHERE l."diagnosticosWhatsAppId" = $1 ORDER BY a."fecha" DESC LIMIT 200`,
      params: [input.leadId],
    });
    return { items: rows.map((r) => ({ id: String(r.id), nota: String(r.nota ?? ''), tipo: String(r.tipo ?? 'Nota'), fecha: String(r.fecha ?? ''), autor: String(r.autor ?? '') })) };
  });

export type ListActivityOutputType = Awaited<ReturnType<typeof listActivity>>;
