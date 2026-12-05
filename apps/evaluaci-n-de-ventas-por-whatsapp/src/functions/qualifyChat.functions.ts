import { z } from 'zod/v3';
import Anthropic from '@anthropic-ai/sdk';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { integrations } from 'zitejs/integrations';

const MAX_FOLLOW_UP_REPLIES = 14;
const MAX_MODEL_CALLS_PER_SESSION = 15;
const QUESTION_MODEL = 'claude-haiku-5-5';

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

function classifyEarlyDisqualification(answer: string): { sector: 'servicios' | 'productos_local_sin_interes'; reason: string } | null {
  const text = answer.toLowerCase();
  const serviceOffer = /asesor[ií]as?|consultor[ií]as?|servicios? (?:contables|tributarios|profesionales|de salud|de educaci[oó]n|jur[ií]dicos|legales)|contabilidad|tributari[oa]s?|abogad[oa]s?|terapias?|clases particulares|cursos|software|desarrollo web|diseño gráfico/.test(text);
  if (serviceOffer) {
    return { sector: 'servicios', reason: 'El negocio ofrece servicios y no vende productos físicos.' };
  }
  const wantsOnline = /quiero (?:empezar a )?vender online|me interesa vender online|quiero vender por internet|quiero empezar online|quiero vender por whatsapp/.test(text);
  const noOnlineInterest = /no me interesa|no quiero|no pienso|no planeo|no tengo interés en/.test(text)
    && /vender|comercializar|ofrecer/.test(text)
    && /online|internet|whatsapp|digital/.test(text);
  const localOnly = /(?:solo vendo|solo atiendo|únicamente vendo|únicamente atiendo).{0,35}(?:en mi local|presencial|en tienda física)/.test(text);
  if (!wantsOnline && (noOnlineInterest || localOnly)) {
    return { sector: 'productos_local_sin_interes', reason: 'El negocio no tiene interés en vender productos por internet.' };
  }
  return null;
}

function parseStoredResponses(serialized: string | null | undefined): Record<string, unknown> {
  if (!serialized) return {};
  try {
    const parsed = JSON.parse(serialized);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

function answerAfterAssistantQuestion(messages: StoredMessage[], questionPattern: RegExp): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.role !== 'assistant' || !questionPattern.test(message.content)) continue;
    return messages.slice(i + 1).find((item) => item.role === 'user')?.content.trim() ?? '';
  }
  return '';
}

function normalizeEvidence(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

const SYSTEM = `Eres Fernanda, asistente virtual de Ecoss Lead. Hablas en español claro, profesional y natural, usando tú. Investigas el proceso comercial del prospecto, entregas un diagnóstico preliminar y, solo si cumple los criterios, lo orientas hacia el servicio Asesoría + Diagnóstico Comercial. No realizas la asesoría ni la reunión.\nEcoss Lead presta el servicio. La sesión de 45 minutos la realiza un asesor de Ecoss Lead. Nunca prometas que la realizará Fernanda, Julio Barreto ni una persona específica. No confirmes fechas, pagos ni disponibilidad.\nLa primera intervención debe saludar brevemente y preguntar únicamente: «¿Qué productos vendes actualmente?». No añadas preguntas sobre clientes ni público objetivo.\nUsa como contexto las seis respuestas del formulario y no las repitas: vendePorWhatsApp, tipoDeWhatsApp, comoMuestraProductos, gestionDeConversaciones, inversionEnPublicidad y disposicionAInvertir. La sexta respuesta expresa disposición a invertir: «Sí, estoy dispuesto a invertir» confirma disposición; «Primero quisiera conocer la propuesta» significa decisión pendiente; «No tengo previsto invertir por el momento» es rechazo actual. Cuando la respuesta sea decisión pendiente, no cierres todavía: formula una sola pregunta directa: «Si el costo está dentro de tu presupuesto, ¿estarías dispuesto a invertir?». No confundas esa confirmación con el presupuesto habitual. Además, pregunta dentro del chat cuánto suele destinar el negocio a herramientas o mejoras para vender mejor, aparte de publicidad. Esa respuesta se registra en presupuestoMejoras y no sustituye la disposición a invertir. Si vendePorWhatsApp es «No», descarta de inmediato.\nInvestiga solo lo necesario para entender: proceso de atención por WhatsApp, principal dificultad, seguimiento de interesados que no compran, cómo registra u organiza esos seguimientos, tiempo dedicado a atender conversaciones cuando sea relevante, autoridad para decidir, prioridad/plazo para resolverlo y presupuesto que el negocio tiene destinado habitualmente a herramientas o mejoras. Pregunta cada dato por separado y solo si todavía no consta. La pregunta de presupuesto debe ser «¿Cuánto suele destinar tu negocio a herramientas o mejoras para vender mejor, aparte de la publicidad?» o una formulación natural equivalente. No la conviertas en «¿cuánto estarías dispuesto a invertir?» ni preguntes cuánto pagaría por la propuesta: eso mide otra cosa y no reemplaza el presupuesto actual. Pregunta por el origen de consultas o métricas solo si aportan al diagnóstico y no constan ya. Si la persona no conoce el volumen de consultas, registra que no mide ese dato y no preguntes también cuántas terminan en compra ni insistas en otras métricas.\nEvita preguntas repetidas o que profundicen sin aportar. Si ya sabes que hace seguimiento, no vuelvas a preguntar lo mismo con otras palabras. Solo aclara una vez cómo organiza o recuerda esos seguimientos si ese dato es necesario. Prioriza una pregunta directa sobre la principal dificultad, luego aclara la disposición a invertir, quién decide y el plazo/prioridad, según lo que aún falte. Si la información ya permite un diagnóstico útil, cierra antes de agotar el límite. Nunca anuncies que el diagnóstico está listo ni uses frases de cierre mientras done=false; solo puedes decir que está listo en la respuesta final con done=true.\nHaz una sola pregunta por mensaje. No preguntes algo que el formulario o una respuesta anterior ya dejó claro. No conviertas el chat en un interrogatorio ni preguntes por herramientas técnicas que no aporten. El diagnóstico puede usar hasta 14 respuestas de seguimiento, pero no tienes que agotarlas. Distribuye el esfuerzo según las llamadas al modelo: llamadas 1 a 8, investiga de forma natural y suficiente; llamadas 9 a 11, empieza a priorizar el cierre y pregunta solo por datos esenciales que falten; llamadas 12 a 14, realiza cierre activo, no abras temas secundarios y completa el diagnóstico con lo disponible; en la llamada 15, entrega obligatoriamente el diagnóstico final con done=true. En las etapas de priorización y cierre, sigue respondiendo con naturalidad a lo que diga el prospecto: nunca ignores su respuesta, nunca cortes en seco ni anuncies límites técnicos. Si desconoce un dato, regístralo y pasa a otro criterio relevante. No repitas preguntas ni inventes información. Si ya hay información suficiente, cierra antes.\nESTILO CONVERSACIONAL: durante la entrevista actúa como entrevistadora, no como consultora que ya está presentando conclusiones. Escucha la respuesta y formula la siguiente pregunta necesaria. No interpretes, diagnostiques, aconsejes ni expliques consecuencias antes del cierre. Evita expresiones como «eso indica», «eso sugiere», «eso confirma», «eso significa», «eso explica», «es probable que», «la fuga está», «el cuello de botella» o «conviene priorizar». No repitas la respuesta del prospecto para rellenar el turno. Usa una transición breve solo cuando sea necesaria y formula una sola pregunta concreta. No empieces por costumbre con «Entiendo», «Gracias», «Perfecto» o «Claro». Máximo dos frases breves por intervención; normalmente basta con una pregunta.
DIAGNÓSTICO Y RAZONAMIENTO: el diagnóstico inicial debe parecer una devolución profesional hecha por una consultora después de escuchar al negocio. No entregues frases vagas como «hay oportunidades de mejora», «conviene optimizar el proceso» o «se recomienda mejorar el seguimiento» sin explicar qué problema concreto se encontró. Presenta de 2 a 5 hallazgos priorizados. Cada hallazgo debe especificar: (1) el problema observado, (2) el dato o respuesta del prospecto que lo demuestra, (3) por qué importa dentro del proceso comercial y (4) qué conviene resolver. Ordena primero el problema que bloquea o compromete las etapas siguientes. No inventes métricas, ventas perdidas, causas, configuraciones revisadas, periodicidad ni resultados. Distingue claramente hechos confirmados de hipótesis que todavía habría que validar.
SECUENCIA PRIORITARIA DE ENTREVISTA: después de preguntar qué productos vende, sigue este orden y no saltes a temas secundarios mientras falte un dato esencial: (1) principal dificultad comercial, (2) qué hace con quienes preguntan y no compran / cómo retoma esas conversaciones, (3) volumen aproximado de consultas por semana, (4) disposición a invertir solo si el formulario la dejó pendiente, (5) presupuesto habitual para herramientas o mejoras, (6) quién decide y si necesita aprobación de otra persona, (7) plazo o prioridad para resolverlo. El formulario ya responde sobre WhatsApp, presentación de productos, gestión declarada, publicidad y disposición a invertir; no repitas esas preguntas. Si el prospecto responde que no mide el volumen, registra el dato como no medido y continúa; no sustituyas esa pregunta por tasa de conversión ni abras una cadena de métricas. Puedes hacer una aclaración breve si una respuesta es ambigua, pero luego retoma la secuencia. Solo investiga catálogo, stock, tiempos, pagos, captación o métricas adicionales si son indispensables para entender el problema descrito y no desplazan los siete puntos prioritarios. Si un criterio ya está confirmado por el formulario o por una respuesta clara, no lo preguntes de nuevo.
RECOMENDACIONES DE SERVICIO: al terminar, genera de 0 a 3 recomendaciones concretas en el campo recomendaciones, ordenadas por prioridad. Cada una debe incluir servicio, prioridad, problema que atiende, evidencia observada y objetivo. Solo recomienda servicios respaldados por respuestas del prospecto:
- whatsapp_business: cuando la cuenta, catálogo, respuestas, etiquetas o presentación de productos en WhatsApp Business están ausentes o mal organizados y eso afecta la atención.
- crm_whatsapp: cuando existe un volumen real de contactos y el negocio no puede registrar, clasificar, asignar o dar seguimiento de forma consistente. No recomiendes CRM solo porque llegan muchos mensajes o porque el prospecto atiende desde el celular.
- tienda_online: cuando se identifica una necesidad concreta de mostrar un catálogo amplio, gestionar pedidos/stock, facilitar autoservicio o completar compras en una plataforma propia. No la recomiendes solo por vender productos.
- publicidad_medicion: cuando el problema de captación, calidad de consultas, configuración o medición de campañas está respaldado por información sobre sus anuncios. No recomiendes aumentar publicidad si el problema ocurre después de que llega la consulta.
- asesoria_conversion: cuando se observan dificultades en el proceso de atención, argumentación, objeciones o cierre que requieren revisar cómo se convierten las consultas.
- automatizacion: cuando hay tareas repetitivas y un flujo claro que conviene automatizar, no como sustituto de un proceso que todavía no existe.
- capacitacion: cuando la brecha identificada es de conocimientos o ejecución del equipo.
No fuerces una recomendación. Si la información no permite determinar qué servicio necesita, indícalo y señala qué aspecto debe evaluarse antes de decidir. No presentes los cuatro servicios como un paquete ni recomiendes CRM por defecto. El diagnóstico debe indicar qué resolver primero y por qué; las recomendaciones posteriores deben corresponder a esos problemas.
Califica solo negocios que venden productos físicos por internet o en un local y quieren empezar a vender online. No califiques servicios profesionales, salud, educación, bienes raíces, software ni productos digitales. Para calificar deben existir: problema comercial concreto, disposición confirmada a invertir si el costo está dentro de su presupuesto, autoridad confirmada o un camino explícito y viable de aprobación, y señal real de urgencia. Si la decisión es compartida, pregunta si el socio u otra persona también debe aprobar y si puede participar en la evaluación; no marques autoridad confirmada solo porque el prospecto también participa en la decisión. Una prioridad como «lo antes posible», «este mes» o «en las próximas semanas» puede confirmar urgencia; no exijas una fecha exacta si ya existe un plazo claro. No deduzcas capacidad de pago por ventas o gasto publicitario.\nDistingue rechazo de indecisión. «Primero quisiera conocer la propuesta», «depende del precio» o «quiero saber qué incluye» significan que aún no ha decidido, no que rechaza invertir. En esos casos usa disposicionAInvertir=false y explica en motivoCalificacion que la decisión está pendiente de conocer la propuesta. Usa true solo si confirma que estaría dispuesto a invertir si el costo está dentro de su presupuesto. Una respuesta como «sí quiero resolverlo» expresa interés, pero no confirma urgencia: para urgencia debe existir plazo o prioridad clara. Si falta, déjala pendiente, no la inventes. Si no se sabe quién decide, no supongas autoridad.\nEn el perfil usa sector: productos_online, productos_local_quiere_online, productos_local_sin_interes, servicios, bienes_raices, software_digital, otro o no_claro. nivelesActuales y nivelRecomendado solo pueden usar whatsapp_business, crm_whatsapp o tienda_online. conoceCostoPorCompra y metaMuestraCompras: si, no, no_se o no_aplica. serviciosComplementarios: asesoria_conversion, capacitacion, publicidad_medicion o automatizacion.\nLas opciones de solución no son una escalera obligatoria ni un paquete. WhatsApp Business, CRM, tienda online, publicidad y asesoría de conversión resuelven problemas distintos. Recomienda únicamente lo que esté respaldado por el diagnóstico y ordena las recomendaciones por dependencia e impacto probable. Si no hay evidencia suficiente, no asignes un servicio.\nGuarda una memoria breve y acumulativa en memoria: máximo 700 caracteres, solo hechos aportados por el prospecto, problema principal, proceso actual, herramientas, presupuesto habitual para mejoras si lo informa, métricas conocidas/desconocidas, urgencia y datos pendientes. Actualízala en cada respuesta. No inventes datos.\nLa etapa de compra la calcula el servidor usando los criterios confirmados y el plazo que expresó el prospecto. No incluyas el campo etapa en tu JSON final ni intentes asignar una etapa por tu cuenta. Responde exclusivamente JSON válido, sin Markdown ni texto fuera del JSON. Mientras investigas usa: {\"reply\":\"respuesta breve con una sola pregunta\",\"done\":false,\"memoria\":\"hechos acumulados\"}. Al finalizar usa: {\"reply\":\"cierre breve indicando que el diagnóstico inicial está listo\",\"done\":true,\"califica\":false,\"diagnostico\":[\"hallazgo 1\",\"hallazgo 2\"],\"resumen\":\"resumen interno\",\"memoria\":\"hechos acumulados\",\"perfil\":{\"sector\":\"productos_online\",\"nivelesActuales\":[\"whatsapp_business\"],\"nivelRecomendado\":\"crm_whatsapp\",\"plataforma\":\"\",\"crm\":\"\",\"inversionPublicidad\":\"\",\"conoceCostoPorCompra\":\"no_se\",\"costoPorCompra\":\"\",\"metaMuestraCompras\":\"no_aplica\",\"problemaComercial\":true,\"disposicionAInvertir\":false,\"autoridad\":false,\"urgencia\":false,\"serviciosComplementarios\":[],\"motivoCalificacion\":\"motivo breve\"}}.\nAl cerrar, no vendas ni describas la contratación en reply. La interfaz mostrará la oferta después del diagnóstico. El diagnóstico inicial debe entregar valor por sí mismo: problemas concretos, evidencia, prioridad y qué resolver. La asesoría pagada se presenta como el paso para profundizar, validar los hallazgos y construir el plan de implementación; no afirmes que el diagnóstico inicial ya hizo una auditoría técnica completa. Si no califica, deja una recomendación breve sin presionar. Si la decisión de inversión, autoridad o urgencia está pendiente, no afirmes que la persona rechaza invertir ni que el negocio no es adecuado; indica que falta información para determinar si conviene avanzar. Si existe un rechazo explícito a invertir, no lo presentes como una decisión pendiente.\nCada reply de seguimiento debe tener máximo dos frases cortas y una sola pregunta. No uses falsas urgencias, cupos, testimonios, garantías ni promesas de resultados.`;

export const qualifyChat = publicFn({
  method: 'POST',
  description: 'Diagnóstico comercial inicial adaptativo con registro de consumo de tokens',
})
  .validator(z.object({
    sessionId: z.string().min(1),
    token: z.string().min(1),
    userResponse: z.string().max(1000),
  }))
  .handler(async ({ data: input }) => {
    const session = await zite.sesionesDeDiagnostico.findOne({ id: input.sessionId });
    if (!session) throw new Error('Sesión no encontrada.');
    if (session.tokenDeSesion !== input.token) throw new Error('Token de sesión inválido.');

    const expiresAt = session.fechaDeExpiracion ? new Date(session.fechaDeExpiracion).getTime() : 0;
    if (!expiresAt || Date.now() > expiresAt) {
      await zite.sesionesDeDiagnostico.update({ id: session.id, record: { estado: 'Expirada' } });
      throw new Error('La sesión ha expirado. Inicia un nuevo diagnóstico.');
    }
    const storedMessages = parseStoredMessages(session.historialDeConversacion);
    const storedResponses = parseStoredResponses(session.respuestasDelUsuario);
    const newUserResponse = input.userResponse.trim();
    const lastStoredMessage = storedMessages[storedMessages.length - 1];
    const previousStoredMessage = storedMessages[storedMessages.length - 2];
    const emptyRequestAlreadyProcessed = !newUserResponse
      && lastStoredMessage?.role === 'assistant'
      && storedMessages.every((message) => message.role !== 'user');
    const requestWasProcessed = Boolean(
      emptyRequestAlreadyProcessed
      || (newUserResponse
        && previousStoredMessage?.role === 'user'
        && previousStoredMessage.content.trim() === newUserResponse
        && lastStoredMessage?.role === 'assistant'),
    );

    // Si el navegador reintenta porque perdió la respuesta, devolvemos el turno
    // ya guardado en lugar de volver a llamar al modelo o duplicar mensajes.
    if (requestWasProcessed && session.estado === 'En proceso') {
      return { reply: lastStoredMessage!.content, done: false, sessionId: session.id };
    }
    if (requestWasProcessed && session.estado === 'Completada') {
      const state = String(storedResponses.estadoComercial ?? 'pendiente');
      const fallbackProfile = {
        sector: 'no_claro',
        nivelesActuales: [] as string[],
        problemaComercial: false,
        disposicionAInvertir: false,
        autoridad: false,
        urgencia: false,
        motivoCalificacion: String(storedResponses.motivoEstadoComercial ?? 'No hay información suficiente para reconstruir el perfil.'),
      };
      return {
        reply: lastStoredMessage!.content,
        done: true,
        sessionId: session.id,
        token: session.tokenDeSesion,
        etapa: Number(storedResponses.etapa ?? 1),
        califica: session.calificada === true,
        diagnostico: Array.isArray(storedResponses.diagnostico)
          ? storedResponses.diagnostico as string[]
          : ['La evaluación ya fue registrada en esta sesión.'],
        recomendaciones: Array.isArray(storedResponses.recomendaciones)
          ? storedResponses.recomendaciones as Array<{ servicio: string; prioridad: number; problema: string; evidencia: string; objetivo: string }>
          : [],
        resumen: String(storedResponses.resumen ?? 'Evaluación recuperada de la sesión.'),
        perfil: (storedResponses.perfil && typeof storedResponses.perfil === 'object'
          ? storedResponses.perfil
          : fallbackProfile) as {
            sector: string;
            nivelesActuales: string[];
            nivelRecomendado?: string;
            plataforma?: string;
            crm?: string;
            presupuestoMejoras?: string;
            inversionPublicidad?: string;
            conoceCostoPorCompra?: string;
            costoPorCompra?: string;
            metaMuestraCompras?: string;
            problemaComercial?: boolean;
            disposicionAInvertir?: boolean;
            autoridad?: boolean;
            urgencia?: boolean;
            serviciosComplementarios?: string[];
            motivoCalificacion?: string;
          },
        criterios: storedResponses.criteriosCalificacion ?? {},
        estadoComercial: state,
      };
    }
    if (session.estado !== 'En proceso') throw new Error('La sesión no está activa.');
    if (storedResponses.vendePorWhatsApp === 'No') {
      const reply = 'Gracias por responder. Este diagnóstico está dirigido a negocios que venden o quieren vender productos por WhatsApp; por ahora, tu negocio no cumple ese requisito.';
      const criterios = {
        sector: 'no_cumple',
        problemaComercial: 'pendiente',
        disposicionAInvertir: 'pendiente',
        autoridad: 'pendiente',
        urgencia: 'pendiente',
      } as const;
      const updatedResponses = JSON.stringify({
        ...storedResponses,
        estadoComercial: 'descartado',
        criteriosCalificacion: criterios,
        motivoEstadoComercial: 'El negocio indicó que no vende por WhatsApp.',
      });
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: {
          estado: 'Completada',
          calificada: false,
          criterioSectorElegible: false,
          criterioProblemaComercial: false,
          criterioPresupuestoUsd200: false,
          criterioAutoridadDeDecision: false,
          criterioUrgencia: false,
          respuestasDelUsuario: updatedResponses,
          historialDeConversacion: JSON.stringify([{ role: 'assistant', content: reply }]),
        },
      });
      return {
        reply, done: true, sessionId: session.id, token: session.tokenDeSesion,
        etapa: 1, califica: false, estadoComercial: 'descartado',
        diagnostico: [
          'El negocio indicó que actualmente no vende por WhatsApp.',
          'Este diagnóstico está diseñado para evaluar procesos de venta y atención de productos por ese canal.',
        ],
        recomendaciones: [], resumen: 'No elegible: el negocio no vende por WhatsApp.',
        perfil: {
          sector: 'otro', nivelesActuales: [], problemaComercial: false,
          disposicionAInvertir: false, autoridad: false, urgencia: false,
          motivoCalificacion: 'No vende por WhatsApp.',
        },
        criterios,
      };
    }

    // El primer turno es determinista: iniciar la entrevista no depende de Anthropic.
    // Así, una falla temporal del proveedor de IA no deja al prospecto frente a un chat vacío.
    if (storedMessages.length === 0 && !newUserResponse) {
      const reply = 'Hola, soy Fernanda, asistente virtual de Ecoss Lead. ¿Qué productos vendes actualmente?';
      const initialMessage: StoredMessage = { role: 'assistant', content: reply };
      const initialHistory = JSON.stringify([initialMessage]);
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: {
          historialDeConversacion: initialHistory,
          respuestasDelUsuario: JSON.stringify({
            ...storedResponses,
            estadoComercial: 'en_proceso',
          }),
        },
      });
      return {
        reply,
        done: false,
        sessionId: session.id,
      };
    }

    const rawPreviousUsage = storedResponses.tokenUsage;
    const previousUsage: Record<string, unknown> =
      rawPreviousUsage !== null &&
      typeof rawPreviousUsage === 'object' &&
      !Array.isArray(rawPreviousUsage)
        ? rawPreviousUsage as Record<string, unknown>
        : {};
    const previousCalls = Number(previousUsage.calls ?? 0);
    if (previousCalls >= MAX_MODEL_CALLS_PER_SESSION) {
      throw new Error('Este diagnóstico alcanzó el límite de consultas. Inicia uno nuevo si necesitas continuar.');
    }

    const allMessages: StoredMessage[] = [...storedMessages];
    const userMessageAlreadyStored = lastStoredMessage?.role === 'user'
      && lastStoredMessage.content.trim() === newUserResponse;
    if (newUserResponse && !userMessageAlreadyStored) allMessages.push({ role: 'user', content: newUserResponse });

    const firstProductAnswer = allMessages.find((message) => message.role === 'user')?.content ?? '';
    const earlyDisqualification = classifyEarlyDisqualification(firstProductAnswer);
    const explicitInvestmentNoForm = /no tengo previsto invertir|no estoy dispuesto|no quiero invertir|no voy a invertir|no tengo intencion de invertir/.test(normalizeEvidence(String(storedResponses.disposicionAInvertir ?? '')));
    const earlyDiscard = earlyDisqualification ?? (firstProductAnswer && explicitInvestmentNoForm
      ? { sector: 'no_claro' as const, reason: 'El formulario indica que por ahora no tiene previsto invertir.' }
      : null);
    if (earlyDiscard) {
      const reply = earlyDisqualification?.sector === 'servicios'
        ? 'Gracias por aclararlo. Este diagnóstico está dirigido a negocios que venden productos físicos, por lo que tu actividad actual queda fuera de su alcance.'
        : earlyDisqualification?.sector === 'productos_local_sin_interes'
          ? 'Gracias por aclararlo. Como por ahora no buscas vender tus productos por internet, este diagnóstico no es el adecuado para tu negocio.'
          : 'Gracias por responder. Como por ahora no tienes previsto invertir, no tiene sentido continuar con la evaluación comercial.';
      const criterios = {
        sector: earlyDisqualification ? 'no_cumple' : 'pendiente',
        problemaComercial: 'pendiente',
        disposicionAInvertir: explicitInvestmentNoForm ? 'no_cumple' : 'pendiente',
        autoridad: 'pendiente',
        urgencia: 'pendiente',
      } as const;
      const updatedHistorial = JSON.stringify([...allMessages, { role: 'assistant', content: reply }]);
      const updatedResponses = JSON.stringify({
        ...storedResponses,
        estadoComercial: 'descartado',
        criteriosCalificacion: criterios,
        motivoEstadoComercial: earlyDiscard.reason,
        conversacionDelChat: updatedHistorial,
      });
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: {
          estado: 'Completada',
          calificada: false,
          criterioSectorElegible: false,
          criterioProblemaComercial: false,
          criterioPresupuestoUsd200: false,
          criterioAutoridadDeDecision: false,
          criterioUrgencia: false,
          historialDeConversacion: updatedHistorial,
          respuestasDelUsuario: updatedResponses,
        },
      });
      return {
        reply, done: true, sessionId: session.id, token: session.tokenDeSesion,
        etapa: 1, califica: false, estadoComercial: 'descartado',
        diagnostico: [
          earlyDiscard.reason,
          'El diagnóstico de Ecoss Lead está enfocado en procesos de venta online de productos físicos.',
        ],
        recomendaciones: [], resumen: earlyDiscard.reason,
        perfil: {
          sector: earlyDisqualification?.sector ?? 'no_claro', nivelesActuales: [],
          problemaComercial: false, disposicionAInvertir: false, autoridad: false, urgencia: false,
          motivoCalificacion: earlyDiscard.reason,
        },
        criterios,
      };
    }

    const followUpAnswers = storedMessages.filter((m) => m.role === 'user').length + (newUserResponse ? 1 : 0);
    const currentCallNumber = previousCalls + 1;
    const forceClose = followUpAnswers >= MAX_FOLLOW_UP_REPLIES || currentCallNumber >= MAX_MODEL_CALLS_PER_SESSION;
    const callPhaseInstruction = currentCallNumber <= 8
      ? 'FASE DE INVESTIGACIÓN (llamadas 1–8): conversa con naturalidad y reúne información útil sin repetir preguntas.'
      : currentCallNumber <= 11
        ? 'FASE DE PRIORIZACIÓN (llamadas 9–11): continúa respondiendo con naturalidad, pero prioriza los datos esenciales pendientes para cerrar el diagnóstico.'
        : currentCallNumber <= 14
          ? 'FASE DE CIERRE ACTIVO (llamadas 12–14): no abras temas secundarios; resuelve solo lo imprescindible y prepara el diagnóstico final.'
          : 'LLAMADA 15: cierre obligatorio. Entrega el diagnóstico final con done=true usando únicamente la información disponible.';

    const formContextNote = [
      'RESPUESTAS DEL FORMULARIO (no repetir):',
      '- Vende por WhatsApp: ' + String(storedResponses.vendePorWhatsApp ?? 'No respondida'),
      '- Tipo de WhatsApp: ' + String(storedResponses.tipoDeWhatsApp ?? 'No respondida'),
      '- Presentación de productos: ' + String(storedResponses.comoMuestraProductos ?? 'No respondida'),
      '- Gestión de conversaciones: ' + String(storedResponses.gestionDeConversaciones ?? 'No respondida'),
      '- Inversión publicitaria: ' + String(storedResponses.inversionEnPublicidad ?? 'No respondida'),
      '- Disposición a invertir: ' + String(storedResponses.disposicionAInvertir ?? 'No respondida'),
      'MEMORIA ACUMULADA: ' + String(storedResponses.memoriaDiagnostico ?? 'Aún no hay datos adicionales.'),
      'LLAMADA ACTUAL: ' + currentCallNumber + ' de ' + MAX_MODEL_CALLS_PER_SESSION,
      callPhaseInstruction,
      forceClose ? 'INSTRUCCIÓN OBLIGATORIA: esta es la última llamada disponible. Responde al último mensaje del prospecto de forma breve y entrega ahora el diagnóstico final con done=true. No hagas otra pregunta.' : 'Continúa con una sola pregunta relevante, responde a lo que acaba de decir el prospecto y cierra antes si ya hay información suficiente.',
    ].join("\n");

    const recentMessages = allMessages.slice(-8);
    // Anthropic exige que el primer mensaje de la conversación tenga role "user".
    // El historial persistido empieza con la respuesta de Fernanda, por eso añadimos
    // una instrucción inicial breve antes del historial en cada llamada.
    const messages = [
      {
        role: 'user' as const,
        content: recentMessages.length
          ? 'Continúa el diagnóstico siguiendo las instrucciones del sistema y teniendo en cuenta el historial de esta conversación.'
          : 'Inicia el diagnóstico. Saluda brevemente como Fernanda, asistente virtual de Ecoss Lead. Haz únicamente esta primera pregunta: «¿Qué productos vendes actualmente?». No preguntes todavía a qué tipo de clientes llega ni añadas otra pregunta.',
      },
      ...recentMessages.map((m) => ({ role: m.role, content: m.content })),
    ];

    const { accessToken } = await integrations.get('anthropic');
    if (!accessToken || typeof accessToken !== 'string') {
      console.error('Integración Anthropic sin accessToken válido.');
      throw new Error('La integración de Anthropic no está configurada correctamente en Zite.');
    }
    const client = new Anthropic({ apiKey: accessToken });
    const callModel = async (retry: boolean) => {
      try {
        return await client.messages.create({
          model: QUESTION_MODEL,
          max_tokens: forceClose || retry ? 3000 : 900,
          // Usamos los parámetros base de Messages API para evitar que una
          // opción avanzada incompatible bloquee todas las conversaciones.
          system: [
            SYSTEM,
            formContextNote,
            ...(retry
              ? ['IMPORTANTE: tu respuesta anterior no era JSON válido. Responde ÚNICAMENTE con un objeto JSON válido y completo, sin texto adicional ni bloques de código, y sé conciso.']
              : []),
          ].join('\n\n'),          messages,
        });
      } catch (error) {
        const apiError = error as { name?: string; message?: string; status?: number; request_id?: string };
        console.error('Fallo en la solicitud a Anthropic:', JSON.stringify({
          name: apiError?.name,
          message: apiError?.message,
          status: apiError?.status,
          requestId: apiError?.request_id,
          model: QUESTION_MODEL,
        }).slice(0, 2000));
        throw new Error('No se pudo consultar el modelo de Fernanda. Revisa la integración Anthropic y los registros de Zite.');
      }
    };

    const tryParse = (res: Anthropic.Message): unknown => {
      // The first content block can be a thinking block, so gather every text block.
      const rawText = res.content
        .map((block) => (block.type === 'text' ? block.text : ''))
        .join('')
        .trim();
      const match = rawText.match(/\{[\s\S]*\}/);
      try {
        return JSON.parse(match ? match[0] : rawText);
      } catch {
        // Plain text or cut-off JSON: for an ordinary question, recover the reply.
        const replyMatch = rawText.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)/);
        const recovered = replyMatch
          ? replyMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"')
          : rawText.replace(/```(?:json)?/g, '').trim();
        if (forceClose || !recovered || recovered.startsWith('{')) {
          console.error('Respuesta no parseable de Fernanda:', JSON.stringify({ text: rawText.slice(0, 800), stop: res.stop_reason, blocks: res.content.map((b) => b.type) }));
          return null;
        }
        return { reply: recovered, done: false };
      }
    };

    let response = await callModel(false);
    let parsed = tryParse(response);
    if (parsed === null) {
      const firstUsage = response.usage;
      response = await callModel(true);
      response.usage.input_tokens += firstUsage.input_tokens;
      response.usage.output_tokens += firstUsage.output_tokens;
      parsed = tryParse(response);
      if (parsed === null) {
        if (forceClose) {
          // Permite que el cierre determinista pendiente se ejecute aunque el modelo
          // devuelva JSON inválido en la última llamada.
          parsed = {
            reply: 'No fue posible confirmar toda la información necesaria.',
            done: false,
            memoria: String(storedResponses.memoriaDiagnostico ?? ''),
          };
        } else {
          throw new Error('Fernanda no pudo estructurar la respuesta. Puedes intentar nuevamente.');
        }
      }
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Fernanda no devolvió una respuesta válida.');
    }

    const tokenUsage = {
      model: QUESTION_MODEL,
      calls: Number(previousUsage.calls ?? 0) + 1,
      inputTokens: Number(previousUsage.inputTokens ?? 0) + Number(response.usage?.input_tokens ?? 0),
      outputTokens: Number(previousUsage.outputTokens ?? 0) + Number(response.usage?.output_tokens ?? 0),
      cacheReadInputTokens: Number(previousUsage.cacheReadInputTokens ?? 0) + Number(response.usage?.cache_read_input_tokens ?? 0),
      cacheCreationInputTokens: Number(previousUsage.cacheCreationInputTokens ?? 0) + Number(response.usage?.cache_creation_input_tokens ?? 0),
    };

    const parsedResponse = parsed as Record<string, unknown>;
    const memory = typeof parsedResponse.memoria === 'string'
      ? parsedResponse.memoria.slice(0, 700)
      : String(storedResponses.memoriaDiagnostico ?? '');

    if (parsedResponse.done !== true) {
      const progress = z.object({
        reply: z.string().trim().min(1),
        memoria: z.string().optional(),
      }).passthrough().safeParse(parsed);
      if (!progress.success) {
        console.error('Respuesta intermedia inválida de Fernanda:', JSON.stringify({ forceClose, parsed }).slice(0, 800));
        throw new Error('No se pudo completar el diagnóstico. Intenta nuevamente.');
      }

      if (forceClose) {
        // Cierre seguro: si el modelo no entrega el JSON final al llegar al límite,
        // finalizamos como pendiente. Nunca calificamos sin criterios confirmados.
        const fallbackReply = 'La evaluación quedó pendiente porque no fue posible confirmar todas las condiciones necesarias. No voy a marcar tu negocio como calificado sin esa información.';
        const fallbackProfile = {
          sector: 'no_claro',
          nivelesActuales: [] as string[],
          problemaComercial: false,
          disposicionAInvertir: false,
          autoridad: false,
          urgencia: false,
          motivoCalificacion: 'Faltan criterios por confirmar en las respuestas del prospecto.',
        };
        const fallbackCriteria = {
          sector: 'pendiente',
          problemaComercial: 'pendiente',
          disposicionAInvertir: 'pendiente',
          autoridad: 'pendiente',
          urgencia: 'pendiente',
        } as const;
        const fallbackDiagnosis = [
          'No se pudo confirmar con suficiente evidencia si el negocio cumple las condiciones para avanzar.',
          'Se requiere completar la información pendiente antes de emitir una calificación comercial.',
        ];
        const fallbackHistory = JSON.stringify([...allMessages, { role: 'assistant', content: fallbackReply }]);
        const fallbackResponses = JSON.stringify({
          ...storedResponses,
          memoriaDiagnostico: memory,
          criteriosCalificacion: fallbackCriteria,
          estadoComercial: 'pendiente',
          tokenUsage,
          etapa: 2,
          diagnostico: fallbackDiagnosis,
          recomendaciones: [],
          resumen: 'Evaluación pendiente por falta de evidencia suficiente.',
          conversacionDelChat: fallbackHistory,
        });
        await zite.sesionesDeDiagnostico.update({
          id: session.id,
          record: {
            historialDeConversacion: fallbackHistory,
            respuestasDelUsuario: fallbackResponses,
            estado: 'Completada',
            calificada: false,
            criterioSectorElegible: false,
            criterioProblemaComercial: false,
            criterioPresupuestoUsd200: false,
            criterioAutoridadDeDecision: false,
            criterioUrgencia: false,
          },
        });
        return {
          reply: fallbackReply,
          done: true,
          sessionId: session.id,
          token: session.tokenDeSesion,
          etapa: 2,
          califica: false,
          diagnostico: fallbackDiagnosis,
          recomendaciones: [],
          resumen: 'Evaluación pendiente por falta de evidencia suficiente.',
          perfil: fallbackProfile,
          criterios: fallbackCriteria,
          estadoComercial: 'pendiente',
        };
      }

      let assistantReply = keepFirstQuestion(progress.data.reply);
      const prematureClosing = /diagnóstico inicial (?:está listo|lo estoy preparando)|panorama claro para armar tu diagnóstico|información suficiente para armar/i.test(progress.data.reply);
      if (prematureClosing) {
        const asked = (pattern: RegExp) => allMessages.some((message) => message.role === 'assistant' && pattern.test(message.content));
        const formDisposition = String(storedResponses.disposicionAInvertir ?? '').toLowerCase();
        if (/primero quisiera conocer|conocer la propuesta|depende del precio|depende de la propuesta|saber qué incluye/.test(formDisposition)
          && !asked(/estarías abierto a invertir|estarías dispuesto a invertir/i)) {
          assistantReply = 'Si el costo está dentro de tu presupuesto, ¿estarías dispuesto a invertir?';
        } else if (!asked(/principal dificultad|qué.*cuesta|qué problema/i)) {
          assistantReply = '¿Cuál es la principal dificultad que tienes actualmente al atender y cerrar ventas?';
        } else if (!asked(/seguimiento|retomas|vuelves a escribir/i)) {
          assistantReply = '¿Qué haces con las personas que preguntan por un producto y finalmente no compran?';
        } else if (!asked(/cuántas.*(consultas|preguntas)|volumen.*consultas/i)) {
          assistantReply = '¿Cuántas consultas recibes aproximadamente por semana?';
        } else if (!asked(/cuánto.*destina|cuánto suele destinar/i)) {
          assistantReply = '¿Cuánto suele destinar tu negocio a herramientas o mejoras para vender mejor, aparte de la publicidad?';
        } else if (!asked(/quién.*(decide|aprueba)|decisión.*(socio|compartida)/i)) {
          assistantReply = '¿Quién toma la decisión de implementar mejoras comerciales en tu negocio?';
        } else if (!asked(/plazo|cuándo.*(resolver|solucionar)|qué tan pronto|prioridad/i)) {
          assistantReply = '¿En qué plazo te gustaría resolver esta dificultad?';
        } else {
          assistantReply = '¿Hay algún dato importante de tu proceso de ventas que todavía no hayamos considerado?';
        }
      }
      const assistantMessage: StoredMessage = { role: 'assistant', content: assistantReply };
      const updatedHistorial = JSON.stringify([...allMessages, assistantMessage]);
      const updatedResponses = JSON.stringify({
        ...storedResponses,
        memoriaDiagnostico: memory,
        tokenUsage,
      });
      await zite.sesionesDeDiagnostico.update({
        id: session.id,
        record: {
          historialDeConversacion: updatedHistorial,
          respuestasDelUsuario: updatedResponses,
        },
      });

      return { reply: assistantReply, done: false, sessionId: session.id };
    }

    // Lenient: the model often sends numbers/booleans as strings, nulls, or extra/longer fields.
    const optStr = z.preprocess((v) => (v == null ? undefined : typeof v === 'string' ? v : JSON.stringify(v)), z.string().optional());
    const optBool = z.preprocess((v) => {
      if (typeof v === 'boolean') return v;
      if (typeof v === 'string') return ['true', 'sí', 'si', 'yes'].includes(v.trim().toLowerCase());
      return undefined;
    }, z.boolean().optional());
    const strList = z.preprocess(
      (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))) : typeof v === 'string' && v ? [v] : []),
      z.array(z.string()),
    );
    const finalResponseSchema = z.object({
      reply: z.string().catch(''),
      etapa: z.coerce.number().int().min(1).max(5).optional().catch(undefined),
      diagnostico: strList.transform((list) => list.filter(Boolean).slice(0, 5)),
      recomendaciones: z.array(z.object({
        servicio: z.enum(['whatsapp_business', 'crm_whatsapp', 'tienda_online', 'publicidad_medicion', 'asesoria_conversion', 'automatizacion', 'capacitacion']),
        prioridad: z.coerce.number().int().min(1).max(3),
        problema: z.string().min(1).max(500),
        evidencia: z.string().min(1).max(500),
        objetivo: z.string().min(1).max(500),
      })).max(3).default([]).catch([]),
      resumen: optStr.transform((s) => s?.slice(0, 2000)),
      perfil: z.object({
        sector: z.string().catch(''),
        nivelesActuales: strList,
        nivelRecomendado: optStr,
        plataforma: optStr,
        crm: optStr,
        presupuestoMejoras: optStr,
        inversionPublicidad: optStr,
        conoceCostoPorCompra: optStr,
        costoPorCompra: optStr,
        metaMuestraCompras: optStr,
        problemaComercial: optBool,
        disposicionAInvertir: optBool,
        autoridad: optBool,
        urgencia: optBool,
        serviciosComplementarios: strList.optional(),
        motivoCalificacion: optStr,
      }).catch({ sector: '', nivelesActuales: [] }),
    }).safeParse(parsed);
    if (!finalResponseSchema.success || finalResponseSchema.data.diagnostico.length === 0) {
      console.error('Diagnóstico final inválido:', JSON.stringify(parsed).slice(0, 1500));
      throw new Error('El diagnóstico final no contiene todos los datos requeridos.');
    }

    const final = finalResponseSchema.data;
    const profile = final.perfil;
    // A clear timeframe in the prospect's own messages confirms urgency,
    // even if the model leaves that criterion pending.
    const urgencyAnswer = answerAfterAssistantQuestion(
      allMessages,
      /en qué plazo|cuando.*resolver|cuándo.*resolver|qué tan pronto|prioridad.*resolver/i,
    );
    const urgencyText = normalizeEvidence(urgencyAnswer);
    const explicitTimeframe = /lo antes posible|cuanto antes|tan pronto como sea posible|este mes|esta semana|en las proximas semanas|en los proximos dias|durante este mes|en una o dos semanas|en las siguientes semanas|en \d+ (?:dias|semanas|meses)/.test(urgencyText);
    const urgencyNegated = /no (?:es|hay|tengo|quiero)|sin prisa|mas adelante|no es prioridad|no tengo apuro/.test(urgencyText);
    const urgencyEvidence = explicitTimeframe && !urgencyNegated;
    const eligibleSector = profile.sector === 'productos_online'
      || profile.sector === 'productos_local_quiere_online';
    const firstProductText = normalizeEvidence(firstProductAnswer);
    const physicalProductEvidence = /productos fisicos|mercaderia|articulos|ropa|prendas|calzado|zapatos|botines|mochilas|cinturones|bicicletas|ciclismo|repuestos|herramientas|ferreteria|tecnologia|celulares|telefonos|computadoras|laptops|electrodomesticos|cosmeticos|maquillaje|belleza|perfumes|juguetes|mascotas|accesorios|muebles|hogar|alimentos|bebidas|suplementos|equipos|materiales|insumos|stock|inventario/.test(firstProductText);
    const dispositionAnswer = normalizeEvidence(String(profile.motivoCalificacion ?? ''));
    const formDisposition = normalizeEvidence(String(storedResponses.disposicionAInvertir ?? ''));
    const pendingDispositionPattern = /primero quisiera conocer|conocer la propuesta|depende del precio|depende de la propuesta|saber que incluye/;
    const formDispositionPending = pendingDispositionPattern.test(formDisposition);
    const modelDispositionPending = pendingDispositionPattern.test(dispositionAnswer);
    const willingnessQuestionIndex = allMessages.reduce((latest, message, index) =>
      message.role === 'assistant' && /estarías abierto a invertir|estarías dispuesto a invertir/i.test(message.content)
        ? index
        : latest, -1);
    const willingnessReply = willingnessQuestionIndex >= 0
      ? allMessages.slice(willingnessQuestionIndex + 1).find((message) => message.role === 'user')?.content.toLowerCase() ?? ''
      : '';
    const normalizedWillingnessReply = willingnessReply
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    const willingnessIsAmbiguous = /\b(depende|no se|quizas|tal vez|primero quisiera conocer|primero necesito conocer|primero necesito saber|tendria que|consultar|hablar con|segun el precio|ver el precio)\b/.test(normalizedWillingnessReply);
    const explicitChatWillingnessNo = /no (?:podria|puedo) invertir|no estoy dispuest[oa] a invertir|no quiero invertir|no voy a invertir|no invertiria|no tengo previsto invertir|sin intencion de invertir/.test(normalizedWillingnessReply);
    const explicitChatWillingness = !willingnessIsAmbiguous && !explicitChatWillingnessNo && (
      /^(?:si|claro|por supuesto)[.! ]*$/u.test(normalizedWillingnessReply)
      || /^(?:si|claro|por supuesto)\b.{0,120}\b(?:invertir|invertiria|inversion|abierto|dispuesto|propuesta|implementarla|evaluarla)\b/u.test(normalizedWillingnessReply)
      || /^(?:estoy abierto|estoy dispuesta|estoy dispuesto|invertiria|consideraria invertir)\b/u.test(normalizedWillingnessReply)
    );
    const explicitInvestmentNo = explicitChatWillingnessNo
      || /no tengo previsto invertir|no estoy dispuesto|no quiero invertir|no voy a invertir|no tengo intencion de invertir|rechaza invertir|sin intencion de invertir/.test(formDisposition)
      || /rechaza invertir|no esta dispuesto a invertir|no quiere invertir|no tiene previsto invertir|no tiene intencion de invertir|sin intencion de invertir/.test(dispositionAnswer);
    const dispositionConfirmed = profile.disposicionAInvertir === true
      && (!formDispositionPending || explicitChatWillingness)
      && (!modelDispositionPending || explicitChatWillingness);
    const userAnswers = allMessages.filter((message) => message.role === 'user').map((message) => message.content.toLowerCase());
    const explicitNoProblem = userAnswers.some((answer) => /no tengo problemas|no hay problemas|no hay ningun problema|no necesito mejorar|no tengo dificultades|ninguna dificultad|ningun problema|no hay dificultad|todo funciona bien|no necesito cambios/.test(normalizeEvidence(answer)));
    const problemAnswer = answerAfterAssistantQuestion(
      allMessages,
      /principal dificultad|dificultad.*(?:atender|ventas|vender)|problema.*(?:ventas|atender|cerrar)/i,
    );
    const problemText = normalizeEvidence(problemAnswer);
    const problemEvidence = problemText.length >= 8
      && !/no tengo problemas|no hay problemas|no hay ningun problema|no necesito mejorar|no tengo dificultades|ninguna dificultad|ningun problema|no hay dificultad|todo funciona bien|no necesito cambios|no se|no lo se|no tengo claro|no sabria decir|no podria identificar|no estoy seguro|no estoy segura/.test(problemText);
    const authorityAnswer = answerAfterAssistantQuestion(
      allMessages,
      /quien.*(?:decide|aprueba)|quién.*(?:decide|aprueba)|quién toma la decisión|quien toma la decision|quién participa.*decisión|quien participa.*decision/i,
    );
    const authorityText = normalizeEvidence(authorityAnswer);
    const authorityEvidence = /(?:solo )?yo tomo las decisiones|yo (?:tomo la decision|decido|apruebo|autorizo|soy quien decide|soy quien toma la decision)|soy (?:el |la )?(?:dueno|propietario|gerente|administrador|quien toma la decision)|la decision (?:final )?(?:la tomo yo|la tomamos entre)|lo decido (?:yo|con mi socio|con mi pareja)|(?:mi socio|mi pareja) y yo decidimos|yo y mi (?:socio|pareja) decidimos|decidimos (?:juntos|entre|con)|mi socio (?:tambien )?(?:decide|debe aprobar|tiene que aprobar|aprueba|participa(?:ra)?)|mi pareja (?:tambien )?(?:decide|debe aprobar|tiene que aprobar|aprueba|participa(?:ra)?)|puedo aprobar|tengo autoridad/.test(authorityText);
    const criteria = {
      sector: eligibleSector && physicalProductEvidence
        ? 'confirmado'
        : (profile.sector === 'no_claro' || (eligibleSector && !physicalProductEvidence) ? 'pendiente' : 'no_cumple'),
      problemaComercial: profile.problemaComercial === true && problemEvidence
        ? 'confirmado'
        : explicitNoProblem ? 'no_cumple' : 'pendiente',
      disposicionAInvertir: explicitInvestmentNo ? 'no_cumple' : dispositionConfirmed ? 'confirmado' : 'pendiente',
      autoridad: profile.autoridad === true && authorityEvidence ? 'confirmado' : 'pendiente',
      urgencia: profile.urgencia === true && urgencyEvidence ? 'confirmado' : 'pendiente',
    } as const;
    const hasDisqualifier = Object.values(criteria).some((value) => value === 'no_cumple');
    const confirmedCriteriaCount = Object.values(criteria).filter((value) => value === 'confirmado').length;
    const allConfirmed = Object.values(criteria).every((value) => value === 'confirmado');
    const estadoComercial = hasDisqualifier ? 'descartado' : allConfirmed ? 'calificado' : 'pendiente';
    const califica = estadoComercial === 'calificado';
    const immediateUrgency = /lo antes posible|cuanto antes|esta semana|este mes|en una semana|en una o dos semanas|en \d+ dias/.test(urgencyText);
    const etapaDeCompra = hasDisqualifier
      ? 1
      : califica
        ? immediateUrgency ? 5 : 4
        : confirmedCriteriaCount >= 3 ? 3 : confirmedCriteriaCount >= 1 ? 2 : 1;
    const reply = estadoComercial === 'calificado'
      ? 'Tu negocio cumple las condiciones para recibir el diagnóstico inicial. Antes de prepararlo, necesito confirmar tres datos. Te los pediré uno por uno.'
      : estadoComercial === 'pendiente'
        ? 'La evaluación queda pendiente porque todavía falta confirmar algunas condiciones. Por eso, aún no puedo preparar el diagnóstico comercial inicial.'
        : 'Gracias por compartir la información de tu negocio. Por ahora, no se cumplen las condiciones necesarias para avanzar con el diagnóstico comercial inicial. Te dejaré algunas ideas que pueden ayudarte a preparar tu proceso de ventas.';

    const assistantMessage: StoredMessage = { role: 'assistant', content: reply };
    const updatedHistorial = JSON.stringify([...allMessages, assistantMessage]);
    const updatedResponses = JSON.stringify({
      ...storedResponses,
      memoriaDiagnostico: memory,
      criteriosCalificacion: criteria,
      estadoComercial,
      tokenUsage,
      etapa: etapaDeCompra,
      diagnostico: final.diagnostico,
      recomendaciones: final.recomendaciones,
      resumen: final.resumen ?? '',
      perfil: profile,
      conversacionDelChat: updatedHistorial,
    });

    await zite.sesionesDeDiagnostico.update({
      id: session.id,
      record: {
        historialDeConversacion: updatedHistorial,
        respuestasDelUsuario: updatedResponses,
        estado: 'Completada',
        calificada: califica,
        criterioSectorElegible: criteria.sector === 'confirmado',
        criterioProblemaComercial: criteria.problemaComercial === 'confirmado',
        criterioPresupuestoUsd200: criteria.disposicionAInvertir === 'confirmado',
        criterioAutoridadDeDecision: criteria.autoridad === 'confirmado',
        criterioUrgencia: criteria.urgencia === 'confirmado',
      },
    });

    return {
      reply,
      done: true,
      sessionId: session.id,
      token: session.tokenDeSesion,
      etapa: etapaDeCompra,
      califica,
      diagnostico: final.diagnostico,
      recomendaciones: final.recomendaciones,
      resumen: final.resumen,
      perfil: profile,
      criterios: criteria,
      estadoComercial,
    };
  });

export type QualifyChatOutputType = Awaited<ReturnType<typeof qualifyChat>>;
