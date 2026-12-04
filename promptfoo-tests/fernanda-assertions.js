/**
 * Quality checks for Fernanda's end-to-end conversation transcript.
 * These deterministic checks validate the interview flow and final qualification.
 */
const CORE_ORDER = [
  ["productos", /qué productos vendes|qué tipo de productos vendes/i],
  ["problema", /principal dificultad|qué.*cuesta.*(atender|whatsapp)|problema.*(hoy|actual)|principal.*dificultad/i],
  ["seguimiento", /seguimiento|qué haces.*(pregunta|cliente|compra|responde)|vuelves a (contactar|escribir)/i],
  ["volumen", /cuántas.*(consultas|preguntas|personas|clientes)|consultas.*(semana|semanales)/i],
];

const ADVICE_MARKERS = [
  /suele indicar/i, /eso sugiere/i, /esto indica/i, /probablemente/i,
  /es probable/i, /eso explica/i, /eso confirma/i, /eso ya dice algo/i,
  /conviene priorizar/i, /el camino claro/i, /simplifica mucho/i,
  /pueden significar/i, /se pierden en el historial/i,
  /antes de decidir/i, /la fuga está/i, /el cuello de botella está/i,
  /queda registrado como/i, /el objetivo correcto/i,
  /importa porque/i, /significa que cualquier propuesta/i,
];

function fernandaMessages(output) {
  return [...String(output).matchAll(/FERNANDA: ([\s\S]*?)(?=\n\n(?:CLIENTE:|RESULTADO FINAL:)|$)/g)]
    .map((m) => m[1].trim())
    .filter(Boolean);
}

function questionText(message) {
  const opening = message.lastIndexOf("¿");
  const closing = message.lastIndexOf("?");
  return opening >= 0
    ? message.slice(opening + 1, closing > opening ? closing : undefined)
    : message;
}

function finalResult(output) {
  const match = String(output).match(/RESULTADO FINAL:\s*([\s\S]*)$/);
  if (!match) return null;
  try { return JSON.parse(match[1]); } catch { return null; }
}

module.exports = (output) => {
  const messages = fernandaMessages(output);
  const questionMessages = messages.filter((message) => message.includes("?"));
  const multiQuestionTurns = questionMessages.filter((message) => (message.match(/\?/g) || []).length > 1);
  const adviceTurns = messages.filter((message) => ADVICE_MARKERS.some((pattern) => pattern.test(message)));

  const positions = CORE_ORDER.map(([name, pattern]) => ({
    name,
    index: messages.findIndex((message) => pattern.test(questionText(message))),
  }));
  const missingCore = positions.filter((item) => item.index < 0).map((item) => item.name);
  const outOfOrder = positions.some((item, index) =>
    index > 0 && item.index >= 0 && positions[index - 1].index >= 0 && item.index <= positions[index - 1].index
  );

  const result = finalResult(output);
  const criteria = result?.criterios || {};
  const requiredCriteria = ["sector", "problemaComercial", "disposicionAInvertir", "autoridad", "urgencia"];
  const invalidCriteria = requiredCriteria.filter((key) => !["pendiente", "confirmado", "no_cumple"].includes(criteria[key]));
  const shouldQualify = requiredCriteria.every((key) => criteria[key] === "confirmado");
  const qualificationConsistent = typeof result?.califica === "boolean" && result.califica === shouldQualify;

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
        ? `Se detectaron interpretaciones anticipadas en ${adviceTurns.length} intervenciones.`
        : "No se detectaron frases típicas de interpretación anticipada.",
    },
    {
      pass: missingCore.length === 0 && !outOfOrder,
      score: missingCore.length === 0 && !outOfOrder ? 1 : 0,
      reason: missingCore.length
        ? `Faltan preguntas esenciales: ${missingCore.join(", ")}.`
        : outOfOrder
          ? "Las preguntas esenciales no aparecen en el orden previsto."
          : "Productos, problema, seguimiento y volumen aparecen en el orden previsto.",
    },
    {
      pass: Boolean(result?.done) && invalidCriteria.length === 0 && qualificationConsistent,
      score: Boolean(result?.done) && invalidCriteria.length === 0 && qualificationConsistent ? 1 : 0,
      reason: !result?.done
        ? "La sesión no llegó a un resultado final válido."
        : invalidCriteria.length
          ? `Criterios ausentes o inválidos al cierre: ${invalidCriteria.join(", ")}.`
          : !qualificationConsistent
            ? "La calificación final no coincide con los criterios confirmados."
            : shouldQualify
              ? "La sesión calificó con todos los criterios esenciales confirmados."
              : "La sesión descartó correctamente el avance porque uno o más criterios siguen pendientes o no cumplen.",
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
