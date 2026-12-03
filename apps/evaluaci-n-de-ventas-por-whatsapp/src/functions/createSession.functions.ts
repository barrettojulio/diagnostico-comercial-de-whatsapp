import { z } from 'zod/v3';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import crypto from 'crypto';

const TOKEN_LENGTH = 32;
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 minutos

function generateToken() {
  return crypto.randomBytes(TOKEN_LENGTH).toString('hex');
}

function expiresAt() {
  return new Date(Date.now() + SESSION_TTL_MS).toISOString();
}

export const createSession = publicFn({
  method: 'POST',
  description: 'Crea una nueva sesión de diagnóstico segura',
})
  .validator(z.object({
    respuestas: z.record(z.string(), z.string()).optional(),
  }))
  .handler(async ({ data: input }) => {
    const token = generateToken();
    const expires = expiresAt();

    const rec = await zite.sesionesDiagnostico.create({
      record: {
        token,
        estado: 'en_proceso',
        expiresAt: expires,
        historial: '',
        respuestas: JSON.stringify(input.respuestas ?? {}),
        calificada: false,
        criterioSector: false,
        criterioProblema: false,
        criterioPresupuesto: false,
        criterioAutoridad: false,
        criterioUrgencia: false,
        lead: null,
      },
    });

    return {
      sessionId: rec.id,
      token,
      expiresAt: expires,
    };
  });

export type CreateSessionOutputType = Awaited<ReturnType<typeof createSession>>;
