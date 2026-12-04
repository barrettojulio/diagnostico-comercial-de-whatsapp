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
    respuestas: z.object({
      vendePorWhatsApp: z.string().min(1),
      tipoDeWhatsApp: z.string().min(1),
      comoMuestraProductos: z.string().min(1),
      gestionDeConversaciones: z.string().min(1),
      inversionEnPublicidad: z.string().min(1),
      disposicionAInvertir: z.string().min(1),
    }),
  }))
  .handler(async ({ data: input }) => {
    const token = generateToken();
    const expires = expiresAt();

    const rec = await zite.sesionesDeDiagnostico.create({
      record: {
        tokenDeSesion: token,
        estado: 'En proceso',
        fechaDeExpiracion: expires,
        historialDeConversacion: '',
        respuestasDelUsuario: JSON.stringify({ ...input.respuestas, estadoComercial: 'en_proceso' }),
        calificada: false,
        criterioSectorElegible: false,
        criterioProblemaComercial: false,
        criterioPresupuestoUsd200: false,
        criterioAutoridadDeDecision: false,
        criterioUrgencia: false,
        leadAsociado: null,
      },
    });

    return {
      sessionId: rec.id,
      token,
      expiresAt: expires,
    };
  });

export type CreateSessionOutputType = Awaited<ReturnType<typeof createSession>>;
