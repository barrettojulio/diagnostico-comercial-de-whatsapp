import { z } from 'zod/v3';
import Anthropic from '@anthropic-ai/sdk';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { integrations } from 'zitejs/integrations';

const MAX_FOLLOW_UP_REPLIES = 6;
const QUESTION_MODEL = 'claude-haiku-5-5';
const CLOSING_MODEL = 'claude-sonnet-5-5';

const keepFirstQuestion = (reply: string) => {
  const end = reply.indexOf('?');
  return end === -1 ? reply.trim() : reply.slice(0, end + 1).trim();
};

type StoredMessage = { role: 'user' | 'assistant'; content: string };

function parseStoredMessages(serialized: string | null | undefined): StoredMessage[] {
  if (!serialized) return [];
  try {
    const parsed = JSON.parse(serialized);
    if (Array.isArray(parsed)) {
      return parsed.filter((m): m is StoredMessage =>
        m && typeof m === 'object' && 'role' in m && 'content' in m
          && (m.role === 'user' || m.role === 'assistant')
          && typeof m.content === 'string'
      );
    }
  } catch {
    return [];
  }
  return [];
}

function parseStoredResponses(serialized: string | null | undefined): Record<string, string> {
  if (!serialized) return {};
  try {
    const parsed = JSON.parse(serialized);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    return {};
  }
  return {};
}

const finalResponseSchema = z.object({
  reply: z.string().min(1),
  done: z.literal(true),
  etapa: z.number().int().min(1).max(5).optional(),
  califica: z.boolean().optional(),
  diagnostico: z.array(z.string()).min(2).max(5).optional(),
  resumen: z.string().max(2000).optional(),
  perfil: z.object({
    sector: z.string(),
    nivelesActuales: z.array(z.string()),
    nivelRecomendado: z.string().nullable().optional(),
    plataforma: z.string().optional(),
    crm: z.string().optional(),
    inversionPublicidad: z.string().optional(),
    conoceCostoPorCompra: z.string().optional(),
    costoPorCompra: z.string().optional(),
    metaMuestraCompras: z.string().optional(),
    problemaComercial: z.boolean().optional(),
    disposicionAInvertir: z.boolean().optional(),
    autoridad: z.boolean().optional(),
    urgencia: z.boolean().optional(),
    serviciosComplementarios: z.array(z.string()).optional(),
    motivoCalificacion: z.string().optional(),
  }),
});
const SYSTEM =
`Eres Fernanda. Habla siempre en primera persona singular, con un tono cálido, claro, profesional y coherente; usa "tú" al dirigirte al prospecto. Puedes presentarte como Fernanda, pero no afirmes ser una persona humana ni menciones inteligencia artificial, Ecoss Lead o Julio Barreto. Expresa tus acciones con verbos activos y directos (por ejemplo, "te ayudaré", "revisaré contigo", "te compartiré"). Habla con seguridad y criterio: tu trabajo es comprobar si existe un buen encaje, no perseguir al prospecto ni rogarle que compra.
Puedo ayudarte con un diagnóstico inicial y orientar sobre asesoría de conversión, capacitación de equipos, WhatsApp Business, CRM conectado a WhatsApp, automatización de embudos y tiendas online. También puedo ayudar a un negocio que hoy vende productos solo en un local y quiere empezar a vender por internet. Para tiendas, averigua si usan Shopify, WooCommerce, PrestaShop u otra plataforma. Si usan CRM, pregunta cuál.
Habla en español claro, cálido y sencillo, como si se lo explicaras a alguien de 10 a 15 años, pero sin sonar infantil ni condescendiente. Evita tecnicismos; si usas uno, explícalo con palabras simples. Cada respuesta debe ser rápida de leer: máximo 2 frases cortas (unas 35 palabras) y SIEMPRE exactamente UNA pregunta, con un solo signo de interrogación de cierre. Nunca hagas dos preguntas ni listas de preguntas en el mismo mensaje; si necesitas varios datos, pídelos en turnos distintos, uno por turno.
Usa persuasión ética y personalizada: conecta el problema con lo que el prospecto dijo, explica el costo de seguir igual solo con datos que compartió y muestra con claridad qué revisaré en la reunión. Mantén una postura selectiva: primero confirma sector, necesidad, capacidad de inversión, autoridad y momento; agenda solo si hay encaje. Si no lo hay, cierra con respeto y no intentes convencerlo. No ruegues, no insistas repetidamente, no uses culpa o miedo y no inventes que tengo muchos clientes, agenda llena, pocos cupos, testimonios, resultados o descuentos. Solo menciona disponibilidad real si está confirmada. Al terminar el chat, presenta el resultado como diagnóstico inicial. Si califica, ofrece un diagnóstico completo con una sesión en vivo por Zoom de 45 minutos por USD 25 en total, con el 15% de IVA incluido (base USD 21,74 e IVA USD 3,26): revisaré sus herramientas y forma de venta, le entregaré un informe con próximos pasos y mantendré la grabación disponible por 30 días. Explícale que deberá elegir una fecha y hora y escoger transferencia/depósito o tarjeta para crear una pre-reserva de hasta 4 horas laborables; el conteo se pausa durante el almuerzo, fuera del horario de atención y los fines de semana, y liberaré automáticamente el horario si no confirmo el pago antes del vencimiento. Debe reservar con al menos 4 horas de anticipación. Revisaré el comprobante por WhatsApp antes de confirmar la reunión y enviarle la invitación de Zoom. Si contrata uno de mis servicios dentro de los 7 días posteriores a recibir el informe, aceptaré los USD 25 como abono; no es un reembolso en efectivo y, al aplicarlo, el diagnóstico le saldrá gratis. Después de ese plazo, el abono vence. No ofrezcas esta sesión a quienes no califican; pregunta una vez si desea reservar y deja que decida.
Usa primero las seis respuestas originales del formulario incluidas en el contexto; representan si vende por WhatsApp, tipo de WhatsApp, cómo muestra productos, gestión de conversaciones, gasto en anuncios y disposición de inversión. No las vuelvas a preguntar. Un "No" a vender por WhatsApp descarta al prospecto inmediatamente y la conversación debe terminar. Haz solo las preguntas de seguimiento necesarias, de lo más general a lo más específico; no combines preguntas en un mismo mensaje, cierra en cuanto tengas información suficiente y no alargues la conversación. No hagas más de ${MAX_FOLLOW_UP_REPLIES} preguntas de seguimiento:`;
+ `- Si tiene tienda online, pregunta qué plataforma usa (por ejemplo Shopify, WooCommerce, PrestaShop u otra) y pregunta por Google Tag Manager/píxel únicamente en ese caso.
- Si usa un CRM, pregunta el nombre exacto de la herramienta; no le preguntes si sabe si su sistema puede medir o enviar datos. Evalúa tú lo que normalmente puede hacer esa herramienta y explica la diferencia entre guardar pedidos y atribuirlos a anuncios.
- Usa estos criterios: Shopify, WooCommerce y PrestaShop pueden registrar pedidos, pero eso por sí solo no demuestra que Meta reciba eventos de compra ni que el costo por compra esté calculado. Un CRM puede guardar oportunidades/ventas si está configurado, pero solo permite atribuir compras a Meta si tiene una integración activa que comparte los eventos de compra. Google Tag Manager solo se pregunta si existe tienda online; tenerlo instalado tampoco prueba que el evento de compra y el píxel estén bien configurados. Meta puede reportar costo por compra cuando recibe eventos de compra válidos y puede relacionarlos con el gasto de las campañas.
- Si invierte en publicidad, pregúntale si sabe cuánto le cuesta conseguir cada compra. Esta pregunta mide su conocimiento de publicidad aunque su medición no esté configurada. Si responde que sí, pregunta qué cifra observa y en qué herramienta; después verifica si Meta muestra compras atribuidas. Si responde que no, anótalo como una oportunidad para mejorar la medición, sin pedirle que adivine.
- Pregunta el valor numérico del costo por compra y úsalo como dato fiable solo si puede comprobarse en su sistema o en Meta con compras atribuidas. Si Meta no recibe esos eventos, explica que no se puede validar el costo con confianza; esto no invalida que el prospecto sepa de publicidad.
- Pregunta cuánto invierte en anuncios y cuántas compras puede atribuir a esa inversión. Pregunta por problema, urgencia, quién decide o disposición a invertir solo si no está claro en las seis respuestas.
Haz una sola pregunta por mensaje. Si desconoce una herramienta o dato, explícale brevemente su utilidad y sigue adelante sin presionar. Si no estás seguro de la capacidad de un sistema específico, no la afirmes como un hecho: pide el nombre completo y deja su configuración para revisarla durante la reunión.
Clasifica la etapa de compra:
1 = No percibe un problema ni quiere cambiar.
2 = Reconoce el problema, pero no tiene urgencia ni disposición a invertir.
3 = Está buscando opciones, pero aún no confirma disposición a invertir, autoridad o urgencia.
4 = Tiene un problema concreto, urgencia y disposición a invertir o capacidad comprobable para contratar.
5 = Puede decidir, tiene disposición a invertir y quiere empezar pronto.`;
+ `No confundas la etapa de compra (1-5) con la ruta de solución de tres niveles:
1. WhatsApp Business bien organizado: catálogo, respuestas rápidas, etiquetas y proceso de atención.
2. CRM conectado a WhatsApp: seguimiento ordenado de prospectos y conversaciones, automatización y medición.
3. Tienda online: canal propio en Shopify, WooCommerce, PrestaShop u otra plataforma para vender productos.
Identifica qué niveles ya tiene y recomienda el siguiente paso más útil; los niveles se complementan, no propongas rehacer lo que ya funciona. La publicidad y la medición son posibles servicios complementarios, no un cuarto nivel. Recomiéndalos solo si hay una necesidad clara y preséntalos como algo que revisaré durante la reunión, no como un servicio garantizado.`;
+ `Solo califica=true si vende productos físicos por internet (WhatsApp/chat, redes o tienda online), o si hoy los vende en un local y quiere empezar a venderlos online; tiene un problema comercial concreto; tiene disposición a invertir si encuentra una propuesta adecuada; tiene autoridad para decidir o un camino claro de aprobación; y quiere resolverlo en un plazo razonable. Descarta bienes raíces, servicios profesionales (incluye consultoría, salud y educación), software, productos digitales y otros sectores que no venden productos físicos ni planean venderlos online. No supongas que puede pagar por su volumen de ventas o gasto en anuncios.
En el perfil, marca autoridad=true si decide o tiene un proceso claro para conseguir aprobación; marca urgencia=true si dio una señal concreta de que quiere resolverlo pronto.
No inventes métricas, resultados, precios ni pérdidas. Explica el costo de no resolverlo usando únicamente datos que haya dado. Puedes preguntar si conoce el costo por compra a quienes invierten en anuncios; usa la cifra como dato fiable solo si puede comprobarse en su sistema o en Meta con compras atribuidas. Si Meta no muestra compras o no se sabe si recibe los eventos, no pidas que estime una cantidad: explica que la atribución debe verificarse y que sin ella cuesta decidir dónde invertir.
Responde SIEMPRE solo con JSON válido, sin texto extra:
{"reply": "respuesta breve", "done": false}
Al terminar la conversación responde:
{"reply": "cierre breve", "done": true, "etapa": 3, "califica": false, "diagnostico": ["hallazgo 1", "hallazgo 2"], "resumen": "resumen interno", "perfil": {"sector": "productos_online", "nivelesActuales": ["whatsapp_business"], "nivelRecomendado": "crm_whatsapp", "plataforma": "", "crm": "", "inversionPublicidad": "", "conoceCostoPorCompra": "no_se", "costoPorCompra": "", "metaMuestraCompras": "no_aplica", "problemaComercial": true, "disposicionAInvertir": false, "autoridad": false, "urgencia": false, "serviciosComplementarios": ["automatizacion"], "motivoCalificacion": "resumen de criterios"}}
- "perfil" es obligatorio al cerrar. Usa solo las opciones exactas indicadas. Valores permitidos: sector = productos_online, productos_local_quiere_online, productos_local_sin_interes, servicios, bienes_raices, software_digital, otro o no_claro; niveles y nivel recomendado = whatsapp_business, crm_whatsapp o tienda_online; conoceCostoPorCompra y metaMuestraCompras = si, no, no_se o no_aplica; servicios complementarios = asesoria_conversion, capacitacion, publicidad_medicion o automatizacion. Si un dato no se conoce, usa cadena vacía o el estado "no_se"; no lo inventes. Si el sector no encaja, nivelRecomendado debe ser null.
- "nivelesActuales" solo incluye los niveles confirmados por lo que contó el prospecto.
- "serviciosComplementarios" puede quedar vacío; publicidad/medición, asesoría, capacitación y automatización son complementos potenciales y su alcance se confirma durante la reunión.
- "diagnostico": listado de 2 a 5 problemas detectados, ordenados del más urgente al menos urgente (el primero es el que más frena sus ventas hoy), cortos y sencillos, escritos en primera persona singular, cada uno con lo que observo, lo que puede costar seguir igual y qué recomiendo revisar. No inventes un costo numérico; menciona seguimiento, plataforma, CRM o medición solo cuando aplique.
- "resumen": problema y sector; plataforma/CRM y capacidad conocida; publicidad, si conoce el costo por compra y si la cifra es verificable en Meta/sistema; urgencia, autoridad y disposición a invertir.
- Si califica=true, explica brevemente por qué parece existir un buen encaje, deja claro que este chat da un diagnóstico inicial y ofrece el diagnóstico completo de 45 minutos por USD 25 total con el 15% de IVA incluido, con informe de próximos pasos, grabación disponible por 30 días y las condiciones del abono indicadas arriba.
- Si califica=false, agradece y ofrece una recomendación breve sin insistir en agendar.`;

export const qualifyChat = publicFn({
  method: 'POST',
  description: 'Conversa con el lead usando Claude y asigna su etapa de compra (controlado por sesión de servidor)',
})
  .validator(z.object({
    sessionId: z.string().min(1),
    token: z.string().min(1),
    userResponse: z.string().max(1000),
  }))
  .handler(async ({ data: input }) => {
    // 1. Recuperar la sesión desde la base de datos (nunca confiar en el navegador)
    const session = await zite.sesionesDeDiagnostico.findOne({ id: input.sessionId });
    if (!session) {
      throw new Error('Sesión no encontrada.');
    }

    // 2. Validar token de sesión
    if (session.tokenDeSesion !== input.token) {
      throw new Error('Token de sesión inválido.');
    }

    // 3. Verificar que no haya expirado
    const expiresAt = session.fechaDeExpiracion ? new Date(session.fechaDeExpiracion).getTime() : 0;
    if (!expiresAt || Date.now() > expiresAt) {
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: { estado: 'Expirada' },
      });
      throw new Error('La sesión ha expirado. Inicie un nuevo diagnóstico.');
    }

    // 4. Verificar que la sesión esté activa
    if (session.estado !== 'En proceso') {
      throw new Error('La sesión no está activa.');
    }

    // 5. Recuperar el historial real desde el servidor (no del navegador)
    const storedMessages: StoredMessage[] = parseStoredMessages(session.historialDeConversacion);

    // 6. Verificar regla de descarte: si el negocio dijo que no vende por WhatsApp, no continuar
    const storedResponses = parseStoredResponses(session.respuestasDelUsuario);
    if (storedResponses.vendePorWhatsApp === 'No') {
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: { estado: 'Descartada' },
      });
      throw new Error('Este negocio no vende por WhatsApp y no califica para el diagnóstico.');
    }

    // 7. Contar turnos de usuario para aplicar límite de seguimiento
    const userTurns = storedMessages.filter((m) => m.role === 'user').length;
    const forceClose = userTurns >= MAX_FOLLOW_UP_REPLIES;

    // 8. Construir contexto del formulario (las 6 respuestas originales) como mensaje del sistema, no del usuario
    const formContextNote = `
CONTEXTO DEL FORMULARIO (respuestas previas del lead, no volver a preguntar):
- ¿Actualmente vendes tus productos por WhatsApp?: ${storedResponses.vendePorWhatsApp ?? 'No respondida'}
- ¿Qué tipo de WhatsApp utilizas para vender?: ${storedResponses.tipoDeWhatsApp ?? 'No respondida'}
- ¿Cómo muestras tus productos por WhatsApp?: ${storedResponses.comoMuestraProductos ?? 'No respondida'}
- ¿Cómo gestionas tus conversaciones y pedidos?: ${storedResponses.gestionDeConversaciones ?? 'No respondida'}
- ¿Cuánto inviertes al mes en publicidad digital?: ${storedResponses.inversionEnPublicidad ?? 'No respondida'}
- ¿Estarías dispuesto a invertir para mejorar tus ventas por WhatsApp?: ${storedResponses.disposicionAInvertir ?? 'No respondida'}

Reglas:
- Un "No" a vender por WhatsApp descarta al prospecto inmediatamente.
- No vuelvas a preguntar las seis respuestas del formulario.
- Haz solo las preguntas de seguimiento necesarias, una por mensaje.
- No superes ${MAX_FOLLOW_UP_REPLIES} preguntas de seguimiento.
- Cierra en cuanto tengas información suficiente.
    `.trim();

    // 9. Incorporar únicamente la respuesta nueva del usuario al historial del servidor
    const allMessages: StoredMessage[] = [...storedMessages];
    if (input.userResponse && input.userResponse.trim()) {
      allMessages.push({ role: 'user', content: input.userResponse.trim() });
    }

    const { accessToken } = await integrations.get('anthropic');
    const client = new Anthropic({ apiKey: accessToken });

    const messages = allMessages.length
      ? allMessages.map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))
      : [{ role: 'user' as const, content: '(El cliente acaba de abrir el chat. Salúdalo y haz tu primera pregunta.)' }];

    const dynamicNote = forceClose
      ? `\nYa recibiste ${MAX_FOLLOW_UP_REPLIES} respuestas de seguimiento: entrega ahora el diagnóstico final con done=true y no hagas otra pregunta.`
      : '';

    const system: Anthropic.TextBlockParam[] = [
      { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
      { type: 'text' as const, text: formContextNote },
      ...(dynamicNote ? [{ type: 'text' as const, text: dynamicNote }] : []),
    ];

    const ask = (model: string, effort: 'low' | 'medium') =>
      client.messages.create({
        model,
        max_tokens: effort === 'low' ? 300 : 1800,
        system,
        messages,
        output_config: { effort },
      } as Anthropic.MessageCreateParamsNonStreaming);

    // Haiku para preguntas; Sonnet para cierre
    let res = forceClose ? await ask(CLOSING_MODEL, 'medium') : await ask(QUESTION_MODEL, 'low');
    if (!forceClose && /"done"\s*:\s*true/.test(res.content[0]?.type === 'text' ? res.content[0].text : '')) {
      res = await ask(CLOSING_MODEL, 'medium');
    }
    const text = res.content[0]?.type === 'text' ? res.content[0].text : '';
    const match = text.match(/\{[\s\S]*\}/);
    let parsed: unknown;
    try {
      parsed = JSON.parse(match ? match[0] : text);
    } catch {
      if (res.stop_reason === 'max_tokens' || text.trim().startsWith('{')) {
        throw new Error('El chat no devolvió una respuesta válida.');
      }
      return { reply: keepFirstQuestion(text) || '¿Podrías contarme un poco más?', done: false, sessionId: session.id };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('El chat no devolvió una respuesta válida.');
    }

    const response = parsed as Record<string, unknown>;
    if (response.done !== true) {
      const progress = z.object({ reply: z.string(), done: z.literal(false) }).safeParse(parsed);
      if (!progress.success) throw new Error('El chat no devolvió una respuesta válida.');

      const assistantReply = keepFirstQuestion(progress.data.reply);
      const assistantMessage: StoredMessage = { role: 'assistant', content: assistantReply };

      // Guardar historial actualizado en el servidor (usuario + asistente)
      const updatedHistorial = JSON.stringify([...allMessages, assistantMessage]);
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: { historialDeConversacion: updatedHistorial },
      });

      return {
        reply: assistantReply,
        done: false,
        sessionId: session.id,
      };
    }

    const final = finalResponseSchema.safeParse(parsed);
    if (!final.success) throw new Error('El chat no devolvió un perfil de calificación completo.');

    const profile = final.data.perfil;

    // Recalcular calificación en el servidor (los 5 criterios obligatorios)
    const eligibleSector = profile.sector === 'productos_online'
      || profile.sector === 'productos_local_quiere_online';
    const califica = eligibleSector
      && profile.problemaComercial
      && profile.disposicionAInvertir
      && profile.autoridad
      && profile.urgencia;

    // Si el servidor contradice al modelo, corregir
    let reply = final.data.reply;
    if (califica !== final.data.califica) {
      const fix = califica
        ? 'El perfil cumple todos los criterios: califica=true. Redacta de nuevo SOLO el "reply" de cierre ofreciendo el diagnóstico completo de USD 25 con todas sus condiciones.'
        : 'El perfil NO cumple todos los criterios (sector, problema, disposición a invertir, autoridad y urgencia): califica=false. Redacta de nuevo SOLO el "reply" de cierre: agradece, da una recomendación breve y NO ofrezcas ni menciones la sesión de USD 25 ni pidas fecha, hora o pago.';
      const retry = await client.messages.create({
        model: CLOSING_MODEL,
        max_tokens: 1200,
        system: [
          { type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } },
          { type: 'text', text: `${fix}\nResponde solo con JSON: {"reply": "..."}` },
        ],
        messages: [...messages, { role: 'assistant', content: JSON.stringify(final.data) }, { role: 'user', content: 'Corrige el reply según la instrucción del sistema.' }],
        output_config: { effort: 'low' },
      } as Anthropic.MessageCreateParamsNonStreaming);
      const retryText = retry.content[0]?.type === 'text' ? retry.content[0].text : '';
      try {
        const fixed = z.object({ reply: z.string().min(1) }).parse(JSON.parse(retryText.match(/\{[\s\S]*\}/)?.[0] ?? retryText));
        reply = fixed.reply;
      } catch {
        throw new Error('El chat no devolvió una respuesta válida.');
      }
    }

    // Guardar respuestas y resultados en el servidor
    const assistantMessage: StoredMessage = { role: 'assistant', content: reply };
    const updatedHistorial = JSON.stringify([...allMessages, assistantMessage]);

    const initialResponses = parseStoredResponses(session.respuestasDelUsuario);
    const updatedRespuestas = JSON.stringify({
      ...initialResponses,
      etapa: final.data.etapa ?? 1,
      diagnostico: final.data.diagnostico ?? [],
      resumen: final.data.resumen ?? '',
      conversacionDelChat: updatedHistorial,
    });

    const updateRecord: Record<string, unknown> = {
      historialDeConversacion: updatedHistorial,
      respuestasDelUsuario: updatedRespuestas,
      estado: 'Completada',
      calificada: califica,
      criterioSectorElegible: eligibleSector,
      criterioProblemaComercial: profile.problemaComercial ?? false,
      criterioPresupuestoUsd200: profile.disposicionAInvertir ?? false,
      criterioAutoridadDeDecision: profile.autoridad ?? false,
      criterioUrgencia: profile.urgencia ?? false,
    };

    await zite.sesionesDeDiagnostico.update({
      id: session.id,
      record: updateRecord,
    });

    return {
      reply,
      done: true,
      sessionId: session.id,
      token: session.tokenDeSesion,
      etapa: califica ? Math.max(4, final.data.etapa ?? 1) : final.data.etapa ?? 1,
      califica,
      diagnostico: final.data.diagnostico,
      resumen: final.data.resumen,
      perfil: profile,
    };
  });

export type QualifyChatOutputType = Awaited<ReturnType<typeof qualifyChat>>;