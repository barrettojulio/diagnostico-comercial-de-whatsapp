import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';

export const getSession = publicFn({
  method: 'POST',
  description: 'Recupera una sesión de diagnóstico usando su token privado',
})
  .validator(z.object({
    sessionId: z.string().min(1),
    token: z.string().min(1),
  }))
  .handler(async ({ data: input }) => {
    const session = await zite.sesionesDeDiagnostico.findOne({ id: input.sessionId });
    if (!session) throw new Error('Sesión no encontrada.');
    if (session.tokenDeSesion !== input.token) throw new Error('Token de sesión inválido.');
    if (session.estado === 'Expirada') throw new Error('La sesión ha expirado. Inicia un nuevo diagnóstico.');

    const expiresAt = session.fechaDeExpiracion ? new Date(session.fechaDeExpiracion).getTime() : 0;
    if (!expiresAt || Date.now() > expiresAt) {
      if (session.estado === 'En proceso') {
        await zite.sesionesDeDiagnostico.update({ id: session.id, record: { estado: 'Expirada' } });
      }
      throw new Error('La sesión ha expirado. Inicia un nuevo diagnóstico.');
    }

    let messages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    let responses: Record<string, unknown> = {};
    try {
      const parsedMessages = session.historialDeConversacion ? JSON.parse(session.historialDeConversacion) : [];
      if (Array.isArray(parsedMessages)) {
        messages = parsedMessages.filter((item) =>
          item && typeof item === 'object'
          && (item.role === 'user' || item.role === 'assistant')
          && typeof item.content === 'string',
        );
      }
      const parsedResponses = session.respuestasDelUsuario ? JSON.parse(session.respuestasDelUsuario) : {};
      if (parsedResponses && typeof parsedResponses === 'object' && !Array.isArray(parsedResponses)) {
        responses = parsedResponses as Record<string, unknown>;
      }
    } catch {
      throw new Error('No se pudo recuperar el historial de esta sesión.');
    }

    const leadValue = session.leadAsociado;
    const leadId = Array.isArray(leadValue) ? leadValue[0] ?? null : leadValue ?? null;

    return {
      sessionId: session.id,
      token: session.tokenDeSesion,
      expiresAt: session.fechaDeExpiracion,
      estado: session.estado,
      calificada: session.calificada === true,
      messages,
      responses,
      leadId,
    };
  });

export type GetSessionOutputType = Awaited<ReturnType<typeof getSession>>;
