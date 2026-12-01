import { z } from 'zod';
import { createEndpoint } from 'zitejs/backend';
import { zite } from 'zitejs/db';
import { Email } from 'zitejs/email';

const NOTIFY_TO = 'ecosslead@gmail.com';
const esc = (s?: string) => (s ?? '—').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export default createEndpoint({
  description: 'Guarda las respuestas del diagnóstico y avisa por correo si el lead es caliente',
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
    conversacionDelChat: z.string().max(8000).optional(),
    resumenDelLead: z.string().max(2000).optional(),
    diagnosticoPersonalizado: z.string().max(2000).optional(),
    origen: z.string().max(200).optional(),
  }),
  outputSchema: z.object({ success: z.boolean(), id: z.string() }),
  execute: async ({ input }) => {
    const rec = await zite.diagnosticosWhatsApp.create({ record: input });
    if ((input.etapaDeCompra ?? 0) >= 4 && input.califica !== false && input.correo) {
      await Email.send({
        to: NOTIFY_TO,
        subject: `🔥 Lead etapa ${input.etapaDeCompra}: ${input.nombresCompletos ?? 'Sin nombre'}`,
        html: `<h2>Nuevo lead caliente (etapa ${input.etapaDeCompra}/5)</h2>
<p><b>Nombre:</b> ${esc(input.nombresCompletos)}<br><b>WhatsApp:</b> ${esc(input.whatsApp)}<br><b>Correo:</b> ${esc(input.correo)}<br><b>Ciudad:</b> ${esc(input.ciudad)}<br><b>Origen:</b> ${esc(input.origen)}</p>
<h3>Resumen</h3><p>${esc(input.resumenDelLead).replace(/\n/g, '<br>')}</p>
<h3>Respuestas</h3><p>Tipo de WhatsApp: ${esc(input.tipoDeWhatsApp)}<br>Cómo muestra productos: ${esc(input.comoMuestraProductos)}<br>Gestión: ${esc(input.gestionDeConversaciones)}<br>Publicidad: ${esc(input.inversionEnPublicidad)}<br>Disposición: ${esc(input.disposicionAInvertir)}</p>
${input.whatsApp ? `<p><a href="https://wa.me/${input.whatsApp.replace(/\D/g, '')}">Escribirle por WhatsApp</a></p>` : ''}`,
      }).catch((e) => console.error('Aviso por correo falló', e));
    }
    return { success: true, id: rec.id };
  },
});
