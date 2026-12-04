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
    nombresCompletos: z.string().trim().min(3).max(150),
    whatsApp: z.string().trim().regex(/^\\+[1-9]\\d{7,14}$/, 'El WhatsApp debe incluir el código de país y tener formato internacional.'),
    correo: z.string().max(150).optional(),
    ciudad: z.string().max(100).optional(),
    nombreNegocio: z.string().trim().min(2).max(150),
    comentariosAdicionales: z.string().max(2000).optional(),
    origen: z.string().max(200).optional(),
  }))
  .handler(async ({ data: input }) => {
    // 1. Validar el token de sesión (nunca confiar en datos del navegador para la calificación)
    const session = await zite.sesionesDeDiagnostico.findOne({ id: input.sessionId });
    if (!session) {
      throw new Error('Sesión no encontrada.');
    }

    // 2. Verificar token
    if (session.tokenDeSesion !== input.token) {
      throw new Error('Token de sesión inválido.');
    }

    // 3. Verificar que no ha expirado
    const expiresAt = session.fechaDeExpiracion ? new Date(session.fechaDeExpiracion).getTime() : 0;
    if (!expiresAt || Date.now() > expiresAt) {
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: { estado: 'Expirada' },
      });
      throw new Error('La sesión ha expirado.');
    }

    // 4. Verificar que está finalizada y calificada en el servidor
    if (session.estado !== 'Completada') {
      throw new Error('La sesión no ha sido completada.');
    }

    if (!session.calificada) {
      throw new Error('El diagnóstico no está calificado en el servidor.');
    }

    // 5. Confirmar que los cinco criterios se cumplen en el servidor
    if (!(session.criterioSectorElegible && session.criterioProblemaComercial && session.criterioPresupuestoUsd200 && session.criterioAutoridadDeDecision && session.criterioUrgencia)) {
      throw new Error('No se cumplen los cinco criterios de calificación.');
    }

    // 6. Recuperar los resultados autoritativos del servidor (no del navegador)
    const storedResponses = session.respuestasDelUsuario ? JSON.parse(session.respuestasDelUsuario) : {};
    const savedName = String(storedResponses.nombreProspecto ?? '').trim();
    const savedWhatsApp = String(storedResponses.whatsappProspecto ?? '').trim();
    const savedBusiness = String(storedResponses.nombreNegocio ?? '').trim();
    if (storedResponses.estadoComercial !== 'proceso_confirmado' || !savedName || !savedWhatsApp || !savedBusiness) {
      throw new Error('El proceso solo puede confirmarse después de guardar nombres completos, WhatsApp y nombre del negocio.');
    }
    if (savedName !== input.nombresCompletos.trim() || savedWhatsApp !== input.whatsApp.trim() || savedBusiness !== input.nombreNegocio.trim()) {
      throw new Error('Los datos de contacto no coinciden con los datos confirmados en la sesión.');
    }
    const etapaDeCompra = Number(storedResponses.etapa ?? 0);
    const resumenDelLead = storedResponses.resumen ?? null;
    const diagnosticoPersonalizado = Array.isArray(storedResponses.diagnostico) && storedResponses.diagnostico.length
      ? storedResponses.diagnostico.map((d: string) => `• ${d}`).join('\n')
      : null;
    const conversacionDelChat = storedResponses.conversacionDelChat ?? null;

    if (!etapaDeCompra || etapaDeCompra < 1 || etapaDeCompra > 5) {
      throw new Error('La etapa de compra no es válida.');
    }

    // 7. Validaciones del servidor basadas en información concreta del formulario
    //    (no únicamente booleanos devueltos por Claude)
    if (storedResponses.vendePorWhatsApp !== 'Sí') {
      throw new Error('El negocio no vende por WhatsApp según los datos del formulario.');
    }
    // Validación de disposición a invertir (sin umbral fijo USD 200)
    if (!storedResponses.disposicionAInvertir || storedResponses.disposicionAInvertir === 'No tengo previsto invertir por el momento.') {
      throw new Error('No hay disposición confirmada para invertir.');
    }

    // 8. Hacer idempotente el registro: si el lead ya quedó vinculado a esta sesión,
    // devolver el mismo registro en lugar de crear un duplicado ante un reintento.
    const existingLeadValue = session.leadAsociado;
    const existingLeadId = Array.isArray(existingLeadValue) ? existingLeadValue[0] : existingLeadValue;
    if (existingLeadId) {
      const existingLead = await zite.diagnosticosWhatsApp.findOne({ id: existingLeadId });
      if (!existingLead) throw new Error('La sesión tiene un lead vinculado que no se pudo recuperar.');
      return { success: true, id: existingLeadId, estadoComercial: 'proceso_confirmado' as const };
    }

    // 9. Crear el registro del cliente con su nombre comercial en el campo dedicado.
    const client = await zite.clientes.create({
      record: { nombre: savedName, negocio: savedBusiness, whatsApp: savedWhatsApp, correo: input.correo ?? null, ciudad: input.ciudad ?? null, estado: 'Prospecto', origen: input.origen ?? null },
    });

    // 10. Crear el diagnóstico y vincularlo al registro del cliente.
    let rec;
    try {
      rec = await zite.diagnosticosWhatsApp.create({
        record: {
          vendePorWhatsApp: storedResponses.vendePorWhatsApp ?? null,
          tipoDeWhatsApp: storedResponses.tipoDeWhatsApp ?? null,
          comoMuestraProductos: storedResponses.comoMuestraProductos ?? null,
          gestionDeConversaciones: storedResponses.gestionDeConversaciones ?? null,
          inversionEnPublicidad: storedResponses.inversionEnPublicidad ?? null,
          disposicionAInvertir: storedResponses.disposicionAInvertir ?? null,
          nombresCompletos: savedName,
          whatsApp: savedWhatsApp,
          correo: input.correo ?? null,
          ciudad: input.ciudad ?? null,
          comentariosAdicionales: input.comentariosAdicionales ?? null,
          clientes: client.id,
          etapaDeCompra,
          califica: true,
          conversacionDelChat,
          resumenDelLead,
          diagnosticoPersonalizado,
          origen: input.origen ?? null,
        },
      });
    } catch (err) {
      await zite.clientes.delete({ id: client.id }).catch(() => {});
      throw new Error(`No se pudo crear el diagnóstico: ${err instanceof Error ? err.message : String(err)}`);
    }

    // 11. Vincular el diagnóstico a la sesión solo si aún no tiene lead.
    //     Zite no expone UPDATE condicional, así que escribimos el lead y luego verificamos
    //     que el valor quede nuestro. Si otro request ya ganó, eliminamos este diagnóstico
    //     huérfano y rechazamos para no dejar registros duplicados ni sesiones bloqueadas.
    try {
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: { leadAsociado: rec.id },
      });
    } catch (err) {
      // Si falla el vínculo, limpiamos el diagnóstico recién creado
      await zite.diagnosticosWhatsApp.delete({ id: rec.id }).catch(() => {});
      await zite.clientes.delete({ id: client.id }).catch(() => {});
      throw new Error(`No se pudo vincular el diagnóstico a la sesión: ${err instanceof Error ? err.message : String(err)}`);
    }

    // Verificar que conseguimos el vínculo antes que otra solicitud concurrente
    const sessionAfterLink = await zite.sesionesDeDiagnostico.findOne({ id: input.sessionId });
    const linkedLeadValue = sessionAfterLink?.leadAsociado;
    const linkedLeadIds = Array.isArray(linkedLeadValue) ? linkedLeadValue : linkedLeadValue ? [linkedLeadValue] : [];
    if (!linkedLeadIds.includes(rec.id)) {
      // Otro request ganó la carrera: limpiar nuestro diagnóstico huérfano
      await zite.diagnosticosWhatsApp.delete({ id: rec.id }).catch(() => {});
      await zite.clientes.delete({ id: client.id }).catch(() => {});
      throw new Error('Este diagnóstico ya fue registrado previamente.');
    }

    // 12. Enviar notificación por correo (no bloqueante)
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

    return { success: true, id: rec.id, estadoComercial: 'proceso_confirmado' as const };
  });
