/**
 * Quality checks for Fernanda's end-to-end conversation transcript.
 * These are deterministic guardrails, not a substitute for human review.
 */
const ORDER = [
  /qué productos vendes|qué tipo de productos vendes/i,
  /principal dificultad|qué.*cuesta.*(atender|whatsapp)|problema.*(hoy|actual)/i,
  /qué haces.*(pregunta|cliente|compra|responde)|seguimiento.*(haces|realizas)|vuelves a (contactar|escribir)/i,
  /cuántas.*(consultas|preguntas|personas|clientes)|consultas.*(semana|semanales)/i,
  /dispuest[oa].*invertir|abiert[oa].*invertir|invertir.*(propuesta|solución)/i,
  /cuánto.*(destina|presupuesto)|presupuesto.*(anual|herramientas|mejoras)/i,
  /quién.*(decide|aprueba)|decides tú|decisión.*(socio|compartida)/i,
  /plazo|para cuándo|cuándo.*(resolver|empezar)|en qué momento/i,
  /cuántas consultas.*(compra|pedido)|conversión|mides.*(compra|pedido)/i,
  /crm|registro.*(consulta|conversación|chat)|organiza.*(consulta|chat)/i,
  /cómo.*(coordina|gestionan).*(pedido|venta)|dónde.*(coordinan|registran).*(pedido|venta)|pedidos.*(whatsapp|llamadas)/i,
  /tiempo.*respuesta|tardas.*(responder|contestar)|demora.*(respuesta|atención)/i,
  /qué.*(te gustaría mejorar|objetivo|buscas)|qué necesitas.*(mejorar|resolver)/i,
  /algo más|otro punto|algo que agregar|información adicional/i,
];

const ADVICE_MARKERS = [
  /suele indicar/i, /eso sugiere/i, /esto indica/i, /probablemente/i,
  /conviene priorizar/i, /el camino claro/i, /simplifica mucho/i,
  /pueden significar/i, /se pierden en el historial/i,
  /antes de decidir/i, /la fuga está/i, /el cuello de botella está/i,
  /eso confirma/i, /queda registrado como/i, /el objetivo correcto/i,
];

function fernandaMessages(output) {
  return [...String(output).matchAll(/FERNANDA: ([\s\S]*?)(?=\n\n(?:CLIENTE:|RESULTADO FINAL:)|$)/g)]
    .map((m) => m[1].trim())
    .filter(Boolean);
}

module.exports = (output) => {
  const messages = fernandaMessages(output);
  const questionMessages = messages.filter((message) => message.includes("?"));
  const multiQuestionTurns = questionMessages.filter((message) => (message.match(/\?/g) || []).length > 1);
  const adviceTurns = messages.filter((message) => ADVICE_MARKERS.some((pattern) => pattern.test(message)));
  const orderProblems = [];

  // The first 14 assistant turns should ask the interview questions in the intended order.
  for (let i = 0; i < ORDER.length; i++) {
    const message = messages[i] || "";
    if (!message || !ORDER[i].test(message)) {
      orderProblems.push({
        pass: false,
        score: 0,
        reason: message
          ? `Turno ${i + 1}: pregunta fuera de orden o no corresponde. Respuesta de Fernanda: "${message.slice(0, 220)}"`
          : `Falta la pregunta ${i + 1} de la entrevista.`,
      });
    }
  }

  const components = [
    {
      pass: messages.length >= 2,
      score: messages.length >= 2 ? 1 : 0,
      reason: `Se detectaron ${messages.length} intervenciones de Fernanda.`,
    },
    {
      pass: multiQuestionTurns.length === 0,
      score: multiQuestionTurns.length === 0 ? 1 : 0,
      reason: multiQuestionTurns.length
        ? `Hay ${multiQuestionTurns.length} intervenciones con más de una pregunta.`
        : "Cada intervención contiene como máximo una pregunta.",
    },
    {
      pass: adviceTurns.length === 0,
      score: adviceTurns.length === 0 ? 1 : 0,
      reason: adviceTurns.length
        ? `Se detectaron interpretaciones o recomendaciones anticipadas en ${adviceTurns.length} intervenciones.`
        : "No se detectaron frases típicas de interpretación o recomendación anticipada.",
    },
    {
      pass: orderProblems.length === 0,
      score: orderProblems.length === 0 ? 1 : 0,
      reason: orderProblems.length
        ? orderProblems.map((item) => item.reason).join(" | ")
        : "Las preguntas aparecen en el orden previsto.",
    },
    {
      pass: String(output).includes('"done": true'),
      score: String(output).includes('"done": true') ? 1 : 0,
      reason: String(output).includes('"done": true')
        ? "La sesión llegó a un resultado final."
        : "La sesión no llegó a un resultado final.",
    },
  ];

  const passed = components.filter((item) => item.pass).length;
  return {
    pass: passed === components.length,
    score: passed / components.length,
    reason: `${passed}/${components.length} controles de calidad aprobados.`,
    componentResults: components,
  };
};
