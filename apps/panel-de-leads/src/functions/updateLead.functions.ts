import { z } from 'zod/v3';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';

const STAPE_DATA_URL = 'https://sst.juliobarreto.com/data?v=2&event=purchase';
const PURCHASE_SENT_NOTE = 'Evento Purchase enviado a Stape.';

async function purchaseWasSent(leadId: string) {
  const { rows } = await zite.sql({
    query: `SELECT a."id" FROM "ActividadLeads" a
      JOIN "ActividadLeadsDiagnosticosWhatsApp" l ON l."actividadLeadsId" = a.id
      WHERE l."diagnosticosWhatsAppId" = $1 AND a."tipo" = $2 AND a."nota" = $3
      LIMIT 1`,
    params: [leadId, 'Nota', PURCHASE_SENT_NOTE],
  });
  return rows.length > 0;
}

async function sendPurchaseToStape(leadId: string, value: number) {
  const payload = {
    event_name: 'purchase',
    v: 2,
    value: Number(value.toFixed(2)),
    currency: 'USD',
    transaction_id: leadId,
    event_id: leadId,
    _dcid_temp: `dcid.1.${Date.now()}.${Math.floor(100000000 + Math.random() * 900000000)}`,
  };
  const response = await fetch(STAPE_DATA_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`Stape Data Client responded with HTTP ${response.status}`);
}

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
    nombresCompletos: z.string().trim().min(3).max(150).optional(),
    nombreNegocio: z.string().trim().min(2).max(150).optional(),
  }))
  .handler(async ({ data: input }) => {
    const { id, nombreNegocio, nombresCompletos, ...fields } = input;
    const needsCurrentRecord = fields.etapaCrm !== undefined || nombreNegocio !== undefined || nombresCompletos !== undefined;
    const current = needsCurrentRecord ? await zite.diagnosticosWhatsApp.findOne({ id }) : undefined;
    if (needsCurrentRecord && !current) throw new Error('No encontré el lead que intentas actualizar.');
    const record = Object.fromEntries(Object.entries({ ...fields, ...(nombresCompletos !== undefined ? { nombresCompletos } : {}) }).filter(([, v]) => v !== undefined));
    if (fields.etapaCrm && fields.etapaCrm !== 'Nuevo' && fields.etapaCrm !== 'Perdido') record.contactado = true;
    const before = fields.etapaCrm ? current : undefined;
    const markingWon = fields.etapaCrm === 'Ganado';
    const purchaseValue = fields.valorEstimado === undefined ? before?.valorEstimado : fields.valorEstimado;
    if (markingWon && before?.califica !== true) {
      throw new Error('Solo se puede marcar como Ganado un lead calificado.');
    }
    if (markingWon && (typeof purchaseValue !== 'number' || !Number.isFinite(purchaseValue) || purchaseValue <= 0)) {
      throw new Error('Actualiza el monto real de la venta antes de marcar el lead como Ganado.');
    }
    const alreadySent = markingWon ? await purchaseWasSent(id) : false;

    await zite.diagnosticosWhatsApp.update({ id, record });

    // Mantener sincronizados los datos editados en el registro Clientes vinculado.
    const linkedClientValue = current?.clientes;
    let linkedClientId = Array.isArray(linkedClientValue) ? linkedClientValue[0] : linkedClientValue;
    if (nombreNegocio !== undefined || nombresCompletos !== undefined) {
      if (linkedClientId) {
        await zite.clientes.update({
          id: linkedClientId,
          record: {
            ...(nombreNegocio !== undefined ? { negocio: nombreNegocio.trim() } : {}),
            ...(nombresCompletos !== undefined ? { nombre: nombresCompletos.trim() } : {}),
          },
        });
      } else {
        const legacyBusiness = (current?.comentariosAdicionales ?? '').match(/(?:^|\\n)Nombre del negocio:\\s*(.*)/i)?.[1]?.trim();
        const client = await zite.clientes.create({
          record: {
            nombre: nombresCompletos?.trim() || current?.nombresCompletos || null,
            negocio: nombreNegocio?.trim() || legacyBusiness || null,
            whatsApp: current?.whatsApp || null,
            correo: current?.correo || null,
            ciudad: current?.ciudad || null,
            estado: 'Prospecto',
            origen: current?.origen || null,
          },
        });
        linkedClientId = client.id;
        await zite.diagnosticosWhatsApp.update({ id, record: { clientes: linkedClientId } });
      }
    }
    if (fields.etapaCrm && before?.etapaCrm !== fields.etapaCrm) {
      await zite.actividadLeads.create({ record: { lead: [id], tipo: 'Cambio de etapa', nota: `Movido a "${fields.etapaCrm}"` } });
    }

    if (!markingWon) return { success: true, purchaseTracking: 'not_applicable' as const };
    if (alreadySent) return { success: true, purchaseTracking: 'already_sent' as const };

    try {
      await sendPurchaseToStape(id, purchaseValue!);
      await zite.actividadLeads.create({ record: { lead: [id], tipo: 'Nota', nota: PURCHASE_SENT_NOTE } });
      return { success: true, purchaseTracking: 'sent' as const };
    } catch (error) {
      console.error(`Purchase event for lead ${id} could not be sent to Stape`, error);
      return { success: true, purchaseTracking: 'failed' as const };
    }
  });
