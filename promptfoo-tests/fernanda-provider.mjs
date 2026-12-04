/**
 * Promptfoo provider for complete end-to-end Fernanda conversation tests.
 * Each Promptfoo test represents one full conversation.
 */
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
    if (!response.ok) {
      throw new Error(`Error HTTP ${response.status} en ${path}: ${data.message || raw}`);
    }
    if (data?.statusCode && data?.message) {
      throw new Error(`Error API en ${path}: ${data.message}`);
    }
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

    let replies = [];
    try {
      replies = Array.isArray(vars.replies)
        ? vars.replies
        : JSON.parse(String(vars.repliesJson || "[]"));
    } catch {
      return { error: "repliesJson no contiene una lista JSON válida." };
    }
    if (!Array.isArray(replies) || replies.some((reply) => typeof reply !== "string")) {
      return { error: "Las respuestas del cliente deben ser una lista de textos." };
    }
    if (replies.length > 14) return { error: "Cada simulación admite como máximo 14 respuestas del cliente." };

    try {
      const session = await this.post("/api/createSession", { respuestas: initialAnswers });
      if (!session.sessionId || !session.token) {
        throw new Error("createSession no devolvió sessionId y token.");
      }

      const transcript = [];
      let result = await this.post("/api/qualifyChat", {
        sessionId: session.sessionId,
        token: session.token,
        userResponse: "",
      });
      transcript.push({ role: "assistant", content: result.reply || "" });

      for (const customerReply of replies) {
        if (result.done) break;
        result = await this.post("/api/qualifyChat", {
          sessionId: session.sessionId,
          token: session.token,
          userResponse: String(customerReply),
        });
        transcript.push({ role: "user", content: String(customerReply) });
        transcript.push({ role: "assistant", content: result.reply || "" });
      }

      const rendered = transcript.map((m) => `${m.role === "assistant" ? "FERNANDA" : "CLIENTE"}: ${m.content}`).join("\n\n");
      const finalData = result.done ? JSON.stringify({
        done: result.done,
        califica: result.califica,
        diagnostico: result.diagnostico,
        recomendaciones: result.recomendaciones,
        perfil: result.perfil,
        criterios: result.criterios,
      }, null, 2) : "La simulación terminó antes del cierre. Ejecuta otra prueba con más respuestas del cliente.";

      return {
        output: `SESIÓN: ${session.sessionId}\n\n${rendered}\n\nRESULTADO FINAL:\n${finalData}`,
        metadata: {
          sessionId: session.sessionId,
          done: Boolean(result.done),
          turns: transcript.length,
          califica: result.califica ?? null,
        },
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }
}
