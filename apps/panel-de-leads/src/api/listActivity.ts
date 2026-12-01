import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';

export default createEndpoint({
  description: 'Lista el historial de actividad de un lead',
  inputSchema: z.object({ leadId: z.string() }),
  outputSchema: z.object({ items: z.array(z.object({ id: z.string(), nota: z.string(), tipo: z.string(), fecha: z.string(), autor: z.string() })) }),
  execute: async ({ input }) => {
    const { rows } = await zite.sql({
      query: `SELECT a."id", a."nota", a."tipo", a."fecha", COALESCE(u."name", u."email", '') AS autor
        FROM "ActividadLeads" a
        JOIN "ActividadLeadsDiagnosticosWhatsApp" l ON l."actividadLeadsId" = a.id
        LEFT JOIN "ziteUsers" u ON u.id = a.created_by
        WHERE l."diagnosticosWhatsAppId" = $1 ORDER BY a."fecha" DESC LIMIT 200`,
      params: [input.leadId],
    });
    return { items: rows.map((r) => ({ id: String(r.id), nota: String(r.nota ?? ''), tipo: String(r.tipo ?? 'Nota'), fecha: String(r.fecha ?? ''), autor: String(r.autor ?? '') })) };
  },
});
