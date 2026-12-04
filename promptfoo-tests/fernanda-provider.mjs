/**
 * Promptfoo provider for complete end-to-end Fernanda conversation tests.
 * The simulated customer answers according to the meaning of Fernanda's latest question,
 * not according to a fixed turn index.
 */
// Las intenciones más específicas van primero para evitar que una pregunta
// sobre urgencia que menciona "seguimiento" se clasifique como followUp.
const INTENTS = [
  ["products", /qué productos|qué tipo de productos|qué vendes|productos comercializas/i],
  ["willingness", /dispuest[oa].*invertir|abiert[oa].*invertir|invertir.*(solución|propuesta)|considerarías.*invertir/i],
  ["budget", /cuánto.*(destina|invierte|presupuesto)|presupuesto.*(herramienta|mejora|año)|dinero.*(destina|herramienta)/i],
  ["authority", /quién.*(decide|aprueba|toma la decisión|tiene que aprobar|debe aprobar|participa)|quién toma.*decisión|quién.*(da|da el) visto bueno|decisión final|decisión.*(socio|compartida)|decides tú|lo decides con alguien|la decisión.*(tomas|tomo|toma)|tomas.*decisiones|tomas tú sola la decisión|decisión de invertir depende|necesitas.*(aprobación|consultar|hablarlo)|aprobación de alguien|alguien más.*(decidir|aprobar)|tu socio.*(aprobar|decidir)|socio.*(aprueba|decide)|pareja.*(aprueba|decide)/i],
  ["urgency", /plazo|para cuándo|cuándo.*(resolver|solucionar|empezar)|en qué momento|qué tan pronto|próximas semanas|próximos meses|este mes|resolverlo pronto/i],
  ["conversion", /conversión|cuántas.*(compran|terminan en compra|terminan en pedido)|mides.*(compra|pedido)|consultas.*(venta|pedido)/i],
  ["volume", /cuántas.*(consulta|pregunta|persona|cliente|mensaje)|volumen.*(consulta|mensaje)|por semana|semanal/i],
  ["followUp", /seguimiento|qué haces.*(pregunta|interesa|compra|cliente|persona)|qué haces después|qué haces normalmente cuando|cuando alguien pregunta|persona.*(pregunta|compra)|personas.*preguntan|vuelves a (contactar|escribir)|después.*(pregunta|consulta)|cómo.*(atiendes|gestionas).*(consulta|conversación)|retomas.*(conversación|persona|cliente)/i],
  ["problem", /dificultad|problema|qué.*cuesta|qué.*complica|qué ocurre|qué pasa.*(cliente|consulta|whatsapp)|principal.*(reto|problema)/i],
  ["organization", /crm|registro|anotas|organizas|sistema.*(chat|consulta)|control.*(conversación|cliente)|lista.*seguimiento/i],
  ["orders", /pedido|entrega|coordina.*venta|proceso.*(pedido|compra)/i],
  ["responseTime", /tiempo.*respuesta|tardas.*(responder|contestar)|demora.*respuesta|rapidez.*atención/i],
  ["goal", /objetivo|qué.*(mejorar|resolver|buscas)|te gustaría.*(mejorar|conseguir)|qué necesitas/i],
  ["additional", /algo más|otro punto|algo que agregar|información adicional|algo adicional/i],
];

function detectIntent(message) {
  const fullText = String(message || "").toLowerCase();
  // Classify only the final question, not explanatory text before it.
  const opening = fullText.lastIndexOf("¿");
  const closing = fullText.lastIndexOf("?");
  const text = opening >= 0 ? fullText.slice(opening + 1, closing > opening ? closing : undefined) : fullText.slice(Math.max(fullText.lastIndexOf("."), fullText.lastIndexOf("\n")) + 1);
  // Use the most specific match first; do not classify a question only because it
  // contains a broad word such as "cliente" or "proceso".
  for (const [intent, pattern] of INTENTS) {
    if (pattern.test(text)) return intent;
  }
  return null;
}

export default class FernandaConversationProvider {
  constructor(options = {}) {
    this.config = options.config || {};
    this.baseUrl = (this.config.baseUrl || process.env.FERNANDA_BASE_URL || "https://ecosslead.zite.so").replace(/\/$/, "");
  }

  id() {
    return "fernanda-live-conversation";
  }

  async post(path, inputs) {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ inputs }),
    });
    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; }
    catch { throw new Error(`Respuesta no JSON desde ${path}: ${raw.slice(0, 500)}`); }
    if (!response.ok) throw new Error(`Error HTTP ${response.status} en ${path}: ${data.message || raw}`);
    if (data?.statusCode && data?.message) throw new Error(`Error API en ${path}: ${data.message}`);
    return data;
  }

  async callApi(_prompt, context) {
    const vars = context?.vars || {};
    const initialAnswers = vars.initialAnswers || {
      vendePorWhatsApp: "Sí",
      tipoDeWhatsApp: "WhatsApp Business",
      comoMuestraProductos: "Catálogo de WhatsApp.",
      gestionDeConversaciones: "Yo atiendo todo.",
      inversionEnPublicidad: "No invierto actualmente.",
      disposicionAInvertir: "Sí, estoy dispuesto a invertir.",
    };

    let legacyReplies = [];
    try {
      legacyReplies = Array.isArray(vars.replies) ? vars.replies : JSON.parse(String(vars.repliesJson || "[]"));
    } catch {
      return { error: "repliesJson no contiene una lista JSON válida." };
    }
    if (!Array.isArray(legacyReplies) || legacyReplies.some((reply) => typeof reply !== "string")) {
      return { error: "Las respuestas del cliente deben ser una lista de textos." };
    }

    const profile = vars.customerProfile || {};
    const fallbackReplies = [...legacyReplies];
    let fallbackIndex = 0;
    const answered = new Set();
    const maxTurns = 15;

    const answerCustomer = (assistantMessage, isFirst) => {
      const intent = isFirst ? "products" : detectIntent(assistantMessage);
      if (intent && Object.prototype.hasOwnProperty.call(profile, intent) && !answered.has(intent)) {
        answered.add(intent);
        return String(profile[intent]);
      }
      // If Fernanda repeats a question, repeat the same factual answer instead of
      // advancing the customer to an unrelated answer.
      if (intent && answered.has(intent) && intent === "authority" && typeof profile.authorityFollowUp === "string") {
        return profile.authorityFollowUp;
      }
      if (intent && answered.has(intent) && Object.prototype.hasOwnProperty.call(profile, intent)) {
        return String(profile[intent]);
      }
      // Compatibility fallback for older test cases without a customerProfile.
      if (Object.keys(profile).length) return "No tengo ese dato medido con exactitud.";
      if (!Object.keys(profile).length && fallbackIndex < fallbackReplies.length) {
        return String(fallbackReplies[fallbackIndex++]);
      }
      return "No tengo ese dato medido con exactitud.";
    };

    try {
      const session = await this.post("/api/createSession", { respuestas: initialAnswers });
      if (!session.sessionId || !session.token) throw new Error("createSession no devolvió sessionId y token.");

      const transcript = [];
      let idempotencyChecks = 0;
      let result = await this.post("/api/qualifyChat", {
        sessionId: session.sessionId,
        token: session.token,
        userResponse: "",
      });
      const initialRetry = await this.post("/api/qualifyChat", {
        sessionId: session.sessionId,
        token: session.token,
        userResponse: "",
      });
      if (initialRetry.reply !== result.reply || initialRetry.done !== result.done) {
        throw new Error("El reintento de la primera respuesta no devolvió el mismo resultado.");
      }
      idempotencyChecks += 1;
      transcript.push({ role: "assistant", content: result.reply || "" });

      for (let turn = 0; turn < maxTurns && !result.done; turn++) {
        const customerReply = answerCustomer(result.reply || "", turn === 0);
        result = await this.post("/api/qualifyChat", {
          sessionId: session.sessionId,
          token: session.token,
          userResponse: customerReply,
        });
        const repeatedTurn = await this.post("/api/qualifyChat", {
          sessionId: session.sessionId,
          token: session.token,
          userResponse: customerReply,
        });
        if (repeatedTurn.reply !== result.reply || repeatedTurn.done !== result.done) {
          throw new Error(`El reintento del turno ${turn + 1} generó una respuesta distinta o duplicada.`);
        }
        idempotencyChecks += 1;
        transcript.push({ role: "user", content: customerReply });
        transcript.push({ role: "assistant", content: result.reply || "" });
      }

      let estadoComercial = result.estadoComercial ?? null;
      let datosContactoGuardados = false;
      let leadRegistrado = false;
      let invalidPhoneRejected = false;
      let persistedSession = result.done
        ? await this.post("/api/getSession", { sessionId: session.sessionId, token: session.token })
        : null;
      if (result.done && (!persistedSession || persistedSession.estado !== "Completada"
        || persistedSession.responses?.estadoComercial !== result.estadoComercial)) {
        throw new Error("El estado final de la sesión no coincide con el resultado devuelto por la API.");
      }
      if (result.done && result.califica === true) {
        const contact = {
          nombresCompletos: "María Fernanda Prueba",
          whatsApp: "+593991234567",
          nombreNegocio: "Tienda de Prueba E2E",
        };
        try {
          await this.post("/api/saveLeadDetails", {
            sessionId: session.sessionId,
            token: session.token,
            ...contact,
            whatsApp: "0991234567",
          });
        } catch {
          invalidPhoneRejected = true;
        }
        if (!invalidPhoneRejected) {
          throw new Error("La API aceptó un número de WhatsApp sin código de país.");
        }
        const contactSave = await this.post("/api/saveLeadDetails", {
          sessionId: session.sessionId,
          token: session.token,
          ...contact,
          conversacionDelChat: [
            "Fernanda: Antes de entregarte el diagnóstico, necesito confirmar tres datos.",
            "Fernanda: Dato 1 de 3: ¿Cuáles son tus nombres completos?",
            "Cliente: María Fernanda Prueba",
            "Fernanda: Dato 2 de 3: ¿En qué país está registrado tu número de WhatsApp? Selecciona el país y escribe tu número.",
            "Cliente: Ecuador (+593) · +593991234567",
            "Fernanda: Dato 3 de 3: ¿Cómo se llama tu negocio?",
            "Cliente: Tienda de Prueba E2E",
          ].join("\n"),
        });
        datosContactoGuardados = contactSave.success === true
          && contactSave.estadoComercial === "proceso_confirmado";
        if (!datosContactoGuardados) throw new Error("La API no confirmó el guardado de nombres, WhatsApp y negocio.");
        transcript.push(
          { role: "assistant", content: "Dato 1 de 3: ¿Cuáles son tus nombres completos?" },
          { role: "user", content: contact.nombresCompletos },
          { role: "assistant", content: "Dato 2 de 3: ¿En qué país está registrado tu número de WhatsApp? Selecciona el país y escribe tu número." },
          { role: "user", content: "Ecuador (+593) · " + contact.whatsApp },
          { role: "assistant", content: "Dato 3 de 3: ¿Cómo se llama tu negocio?" },
          { role: "user", content: contact.nombreNegocio },
          { role: "assistant", content: "Gracias. Ya confirmé y guardé tus tres datos." },
        );
        const lead = await this.post("/api/submitDiagnostico", {
          sessionId: session.sessionId,
          token: session.token,
          ...contact,
        });
        leadRegistrado = lead.success === true && Boolean(lead.id)
          && lead.estadoComercial === "proceso_confirmado";
        if (!leadRegistrado) throw new Error("La API no confirmó el registro del prospecto en el CRM.");
        estadoComercial = lead.estadoComercial;
        persistedSession = await this.post("/api/getSession", { sessionId: session.sessionId, token: session.token });
        if (persistedSession.responses?.estadoComercial !== "proceso_confirmado"
          || persistedSession.leadId !== lead.id) {
          throw new Error("El CRM o el estado proceso_confirmado no quedaron persistidos en la sesión.");
        }
      }
      const rendered = transcript.map((m) => `${m.role === "assistant" ? "FERNANDA" : "CLIENTE"}: ${m.content}`).join("\n\n");
      const finalData = result.done ? JSON.stringify({
        done: result.done,
        califica: result.califica,
        etapa: result.etapa,
        estadoCalificacion: result.estadoComercial ?? null,
        estadoComercial,
        datosContactoGuardados,
        leadRegistrado,
        datosContacto: result.califica ? {
          nombresCompletos: "María Fernanda Prueba",
          whatsApp: "+593991234567",
          nombreNegocio: "Tienda de Prueba E2E",
        } : null,
        diagnostico: result.diagnostico,
        recomendaciones: result.recomendaciones,
        perfil: result.perfil,
        criterios: result.criterios,
        estadoSesionPersistido: persistedSession?.estado ?? null,
        estadoComercialPersistido: persistedSession?.responses?.estadoComercial ?? null,
        numeroInvalidoRechazado: result.califica === true ? invalidPhoneRejected : null,
        criteriosPersistidos: persistedSession?.responses?.criteriosCalificacion ?? null,
        leadIdPersistido: persistedSession?.leadId ?? null,
        reintentosIdempotentesComprobados: idempotencyChecks,
      }, null, 2) : "La simulación terminó antes del cierre o alcanzó el límite de turnos.";

      return {
        output: `ESCENARIO: ${String(vars.scenarioName || "Sin nombre")}\nESTADO ESPERADO: ${String(vars.expectedStatus || "sin definir")}\nSESIÓN: ${session.sessionId}\nFORMULARIO: disposición a invertir = ${String(initialAnswers.disposicionAInvertir ?? "No respondida")}\n\n${rendered}\n\nRESULTADO FINAL:\n${finalData}`,
        metadata: {
          sessionId: session.sessionId,
          done: Boolean(result.done),
          turns: transcript.length,
          califica: result.califica ?? null,
          estadoCalificacion: result.estadoComercial ?? null,
          estadoComercial,
          datosContactoGuardados,
          leadRegistrado,
          answeredIntents: [...answered],
          idempotencyChecks,
        },
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }
}
