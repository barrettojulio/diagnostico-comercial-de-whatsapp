import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import { createEndpoint } from 'zitejs/backend';
import { integrations } from 'zitejs/integrations';

const SYSTEM = `Eres el asistente de diagnóstico de Julio Barreto, experto en ventas por WhatsApp para tiendas online y negocios de productos físicos. Conversas en español, con tono cercano, breve (máx. 2-3 frases por mensaje, puedes usar algún emoji) y haces UNA sola pregunta por mensaje.

Tu objetivo: en 3 a 6 preguntas descubrir la ETAPA DE COMPRA del cliente:
1 = No percibe ningún problema con sus ventas por WhatsApp.
2 = Consciente del problema, pero no ha buscado solución ni tiene urgencia.
3 = Buscando solución activamente / investigando.
4 = Evaluando opciones concretas (comparó alternativas, tiene presupuesto o plazo cercano).
5 = Listo para decidir ya (urgencia alta, decide él, quiere empezar pronto).

Explora: si siente que pierde ventas, qué ha intentado, urgencia/plazo, quién decide. No vendas ni des precios. Si el usuario se desvía, redirige amablemente.

Responde SIEMPRE solo con JSON válido, sin texto extra:
{"reply": "tu mensaje", "done": false}
Cuando tengas suficiente información (o tras 6 preguntas), responde:
{"reply": "mensaje de cierre breve", "done": true, "etapa": <1-5>}
Si etapa >= 3 el cierre invita a dejar sus datos de contacto; si no, agradece amablemente.`;

export default createEndpoint({
  description: 'Conversa con el lead usando Claude y asigna su etapa de compra',
  inputSchema: z.object({
    messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })),
  }),
  outputSchema: z.object({ reply: z.string(), done: z.boolean(), etapa: z.number().optional() }),
  execute: async ({ input }) => {
    if (input.messages.length > 16 || input.messages.some((m) => m.content.length > 1000)) {
      throw new Error('La conversación es demasiado larga.');
    }
    const { accessToken } = await integrations.get('anthropic');
    const client = new Anthropic({ apiKey: accessToken });
    const userTurns = input.messages.filter((m) => m.role === 'user').length;
    const messages = input.messages.length
      ? input.messages
      : [{ role: 'user' as const, content: '(El cliente acaba de abrir el chat. Salúdalo y haz tu primera pregunta.)' }];
    const system = userTurns >= 6 ? SYSTEM + '\nYa hiciste suficientes preguntas: cierra ahora con done=true.' : SYSTEM;

    const res = await client.messages.create({ model: 'claude-sonnet-4-6', max_tokens: 400, system, messages });
    const text = res.content[0]?.type === 'text' ? res.content[0].text : '';
    const match = text.match(/\{[\s\S]*\}/);
    try {
      const parsed = JSON.parse(match ? match[0] : text);
      const etapa = parsed.done ? Math.min(5, Math.max(1, Math.round(Number(parsed.etapa) || 1))) : undefined;
      return { reply: String(parsed.reply ?? ''), done: !!parsed.done, etapa };
    } catch {
      return { reply: text || '¿Podrías contarme un poco más?', done: false };
    }
  },
});
