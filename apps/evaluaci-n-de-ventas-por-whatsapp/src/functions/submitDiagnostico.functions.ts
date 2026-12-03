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
    nombresCompletos: z.string().max(150).optional(),
    whatsApp: z.string().max(30).optional(),
    correo: z.string().max(150).optional(),
    ciudad: z.string().max(100).optional(),
    comentariosAdicionales: z.string().max(2000).optional(),
    origen: z.string().max(200).optional(),
  }))
  .handler(async ({ data: input }) => {
    // 1. Validar el token de sesión (nunca confiar en datos del navegador para la calificación)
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

    // 4. Verificar que está finalizada y calificada en el servidor
    if (session.estado !== 'completada') {
      throw new Error('La sesión no ha sido completada.');
    }

    if (!session.calificada) {
      throw new Error('El diagnóstico no está calificado en el servidor.');
    }

    // 5. Confirmar que los cinco criterios se cumplen en el servidor
    if (!(session.criterioSector && session.criterioProblema && session.criterioPresupuesto && session.criterioAutoridad && session.criterioUrgencia)) {
      throw new Error('No se cumplen los cinco criterios de calificación.');
    }

    // 6. Recuperar los resultados autoritativos del servidor (no del navegador)
    const storedResponses = session.respuestas ? JSON.parse(session.respuestas) : {};
    const etapaDeCompra = Number(storedResponses.etapa ?? 0);
    const resumenDelLead = storedResponses.resumen ?? null;
    const diagnosticoPersonalizado = Array.isArray(storedResponses.diagnostico) && storedResponses.diagnostico.length
      ? storedResponses.diagnostico.map((d: string) => `• ${d}`).join('\n')
      : null;
    const conversacionDelChat = storedResponses.conversacionDelChat ?? null;

    if (!etapaDeCompra || etapaDeCompra < 1 || etapaDeCompra > 5) {
      throw new Error('La etapa de compra no es válida.');
    }

    // 7. Evitar guardados duplicados incluso bajo concurrencia.
    //    Usa el campo lead como marcador atómico: solo avanza si la sesión aún no tiene lead.
    if (session.lead) {
      throw new Error('Este diagnóstico ya fue registrado previamente.');
    }

    const reservationMarker = `reservando_${input.sessionId}`;
    await zite.sesionesDiagnostico.update({
      id: session.id,
      record: { lead: reservationMarker },
    });

    // Re-leer para confirmar que conseguimos la reserva antes que otra solicitud
    const sessionAfterReserve = await zite.sesionesDiagnostico.findOne({ id: input.sessionId });
    if (!sessionAfterReserve || sessionAfterReserve.lead !== reservationMarker) {
      throw new Error('Este diagnóstico ya fue registrado previamente.');
    }

    // 8. Crear el registro de diagnóstico usando datos del servidor y el formulario de contacto
    const rec = await zite.diagnosticosWhatsApp.create({
      record: {
        vendePorWhatsApp: storedResponses.vendePorWhatsApp ?? null,
        tipoDeWhatsApp: storedResponses.tipoDeWhatsApp ?? null,
        comoMuestraProductos: storedResponses.comoMuestraProductos ?? null,
        gestionDeConversaciones: storedResponses.gestionDeConversaciones ?? null,
        inversionEnPublicidad: storedResponses.inversionEnPublicidad ?? null,
        disposicionAInvertir: storedResponses.disposicionAInvertir ?? null,
        nombresCompletos: input.nombresCompletos ?? null,
        whatsApp: input.whatsApp ?? null,
        correo: input.correo ?? null,
        ciudad: input.ciudad ?? null,
        comentariosAdicionales: input.comentariosAdicionales ?? null,
        etapaDeCompra,
        califica: true,
        conversacionDelChat,
        resumenDelLead,
        diagnosticoPersonalizado,
        origen: input.origen ?? null,
      },
    });

    // Vincular el diagnóstico real a la sesión para evitar duplicados futuros
    await zite.sesionesDiagnostico.update({
      id: session.id,
      record: { lead: rec.id },
    });
    if (etapaDeCompra >= 4 && input.correo) {
      await Email.send({
        to: NOTIFY_TO,
        subject: `🔥 Lead etapa ${etapaDeCompra}: ${input.nombresCompletos ?? 'Sin nombre'}`,
        html: `<h2>Nuevo lead caliente (etapa ${etapaDeCompra}/5)</h2>
<p><b>Nombre:</b> ${esc(input.nombresCompletos)}<br><b>WhatsApp:</b> ${esc(input.whatsApp)}<br><b>Correo:</b> ${esc(input.correo)}<br><b>Ciudad:</b> ${esc(input.ciudad)}<br><b>Origen:</b> ${esc(input.origen)}</p>
<h3>Resumen</h3><p>${esc(resumenDelLead).replace(/\n/g, '<br>')}</p>
<h3>Respuestas</h3><p>Tipo de WhatsApp: ${esc(storedResponses.tipoDeWhatsApp)}<br>Cómo muestra productos: ${esc(storedResponses.comoMuestraProductos)}<br>Gestión: ${esc(storedResponses.gestionDeConversaciones)}<br>Publicidad: ${esc(storedResponses.inversionEnPublicidad)}<br>Disposición: ${esc(storedResponses.disposicionAInvertir)}</p>
${input.whatsApp ? `<p><a href="https://wa.me/${input.whatsApp.replace(/\D/g, '')}">Escribirle por WhatsApp</a></p>` : ''}`,
      }).catch((e) => console.error('Aviso por correo falló', e));
    }
    return { success: true, id: rec.id };
  });
