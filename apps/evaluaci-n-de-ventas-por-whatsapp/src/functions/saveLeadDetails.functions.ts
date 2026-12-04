import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';

export const saveLeadDetails = publicFn({
  method: 'POST',
  description: 'Guarda los datos de contacto proporcionados antes de generar el diagnóstico',
})
  .validator(z.object({
    sessionId: z.string().min(1),
    token: z.string().min(1),
    nombresCompletos: z.string().trim().min(3).max(150),
    whatsApp: z.string().trim().regex(/^\\+[1-9]\\d{7,14}$/, 'El WhatsApp debe incluir el código de país y tener formato internacional.'),
    nombreNegocio: z.string().trim().min(2).max(150),
    conversacionDelChat: z.string().max(30000).optional(),
  }))
  .handler(async ({ data: input }) => {
    const session = await zite.sesionesDeDiagnostico.findOne({ id: input.sessionId });
    if (!session) throw new Error('Sesión no encontrada.');
    if (session.tokenDeSesion !== input.token) throw new Error('Token de sesión inválido.');

    const expiresAt = session.fechaDeExpiracion ? new Date(session.fechaDeExpiracion).getTime() : 0;
    if (!expiresAt || Date.now() > expiresAt) throw new Error('La sesión ha expirado.');
    if (session.estado !== 'Completada' || !session.calificada) {
      throw new Error('Solo se pueden guardar datos en un diagnóstico completado y calificado.');
    }

    let storedResponses: Record<string, unknown> = {};
    try {
      storedResponses = session.respuestasDelUsuario ? JSON.parse(session.respuestasDelUsuario) : {};
    } catch {
      throw new Error('No se pudieron leer las respuestas de la sesión.');
    }

    await zite.sesionesDeDiagnostico.update({
      id: session.id,
      record: {
        respuestasDelUsuario: JSON.stringify({
          ...storedResponses,
          nombreProspecto: input.nombresCompletos,
          whatsappProspecto: input.whatsApp,
          nombreNegocio: input.nombreNegocio,
          estadoComercial: 'proceso_confirmado',
          ...(input.conversacionDelChat ? { conversacionDelChat: input.conversacionDelChat } : {}),
        }),
      },
    });

    return { success: true, estadoComercial: 'proceso_confirmado' as const };
  });
