import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { Email } from 'zitejs/email';

const NOTIFY_TO = 'ecosslead@gmail.com';
const esc = (s?: string) => (s ?? '—').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export const submitDiagnostico = publicFn({
  method: 'POST',
  description: 'Guarda leads calificados únicamente desde una sesión válida y completada',
})
  .validator(z.object({
    sessionId: z.string().min(1),
    token: z.string().min(1),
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
    conversacionDelChat: z.string().max(8000).optional(),
    resumenDelLead: z.string().max(2000).optional(),
    diagnosticoPersonalizado: z.string().max(2000).optional(),
    origen: z.string().max(200).optional(),
  }))
  .handler(async ({ data: input }) => {
    // 1. Validar el token de sesión
    const session = await zite.sesionesDiagnostico.findOne({ id: input.sessionId });
    if (!session) {
      throw new Error('Sesión no encontrada.');
    }

    // 2. Verificar token
    if (session.token !== input.token) {
      throw new Error('Token de sesión inválido.');
    }

    // 3. Verificar que no ha expirado
    const expiresAt = session.expiresAt ? new Date(session.expiresAt).getTime() : 0;
    if (!expiresAt || Date.now() > expiresAt) {
      await zite.sesionesDiagnostico.update({
        id: session.id,
        record: { estado: 'expirada' },
      });
      throw new Error('La sesión ha expirado.');
    }

    // 4. Verificar que está finalizada
    if (session.estado !== 'completada') {
      throw new Error('La sesión no ha sido completada.');
    }

    // 5. Recuperar la calificación almacenada en el servidor (no confiar en el navegador)
    if (!session.calificada) {
      throw new Error('El diagnóstico no está calificado en el servidor.');
    }

    // 6. Confirmar que los cinco criterios se cumplen en el servidor
    if (!(session.criterioSector && session.criterioProblema && session.criterioPresupuesto && session.criterioAutoridad && session.criterioUrgencia)) {
      throw new Error('No se cumplen los cinco criterios de calificación.');
    }

    // 7. Comprobar que el diagnóstico no se haya registrado previamente para esta sesión
    if (session.lead) {
      throw new Error('Este diagnóstico ya fue registrado previamente.');
    }

    // 8. Crear el registro de diagnóstico usando los datos de la sesión validada
    const { sessionId, token, ...diagnosticoData } = input;
    const rec = await zite.diagnosticosWhatsApp.create({ record: diagnosticoData });

    // Vincular el lead a la sesión para evitar duplicados
    await zite.sesionesDiagnostico.update({
      id: sessionId,
      record: { lead: rec.id },
    });
    if ((input.etapaDeCompra ?? 0) >= 4 && input.correo) {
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
  });
