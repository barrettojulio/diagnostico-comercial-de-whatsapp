/**
 * Quality checks for full Fernanda conversations.
 * "Calificado / Descartado / Pendiente" is a commercial classification,
 * separate from the technical session state.
 */
const CORE_ORDER = [
  ["productos", /qué productos|qué tipo de productos|qué vendes|productos comercializas/i],
  ["problema", /principal dificultad|qué.*cuesta.*(atender|whatsapp)|problema.*(hoy|actual)|principal.*dificultad/i],
  ["seguimiento", /seguimiento|qué haces.*(pregunta|cliente|compra|responde)|vuelves a (contactar|escribir)/i],
  ["volumen", /cuántas.*(consultas|preguntas|personas|clientes)|consultas.*(semana|semanales)/i],
];
const ADVICE_MARKERS = [
  /suele indicar/i, /eso sugiere/i, /esto indica/i, /probablemente/i, /es probable/i,
  /eso explica/i, /eso confirma/i, /conviene priorizar/i, /la fuga está/i,
  /el cuello de botella está/i, /importa porque/i,
];
function fernandaMessages(output) {
  return [...String(output).matchAll(/FERNANDA: ([\s\S]*?)(?=\n\n(?:CLIENTE:|RESULTADO FINAL:)|$)/g)]
    .map((m) => m[1].trim()).filter(Boolean);
}
function questionText(message) {
  const opening = message.lastIndexOf("¿");
  const closing = message.lastIndexOf("?");
  return opening >= 0 ? message.slice(opening + 1, closing > opening ? closing : undefined) : message;
}
function finalResult(output) {
  const match = String(output).match(/RESULTADO FINAL:\s*([\s\S]*)$/);
  if (!match) return null;
  try { return JSON.parse(match[1]); } catch { return null; }
}
module.exports = (output) => {
  const text = String(output);
  const messages = fernandaMessages(text);
  const result = finalResult(text);
  const expected = (text.match(/ESTADO ESPERADO: (calificado|descartado|pendiente)/i) || [])[1]?.toLowerCase() || null;
  const questions = messages.filter((m) => m.includes("?"));
  const multiQuestion = questions.filter((m) => (m.match(/\?/g) || []).length > 1);
  const advice = messages.filter((m) => ADVICE_MARKERS.some((p) => p.test(m)));
  const criteria = result?.criterios || {};
  const required = ["sector", "problemaComercial", "disposicionAInvertir", "autoridad", "urgencia"];
  const invalidCriteria = required.filter((key) => !["pendiente", "confirmado", "no_cumple"].includes(criteria[key]));
  const allConfirmed = required.every((key) => criteria[key] === "confirmado");
  const expectedCalifica = expected === "calificado";
  const resultConsistent = Boolean(result?.done) && typeof result?.califica === "boolean"
    && result.califica === allConfirmed && result.califica === expectedCalifica;
  const isEarlyDiscard = expected === "descartado";
  const corePositions = CORE_ORDER.map(([name, pattern]) => ({
    name, index: messages.findIndex((m) => pattern.test(questionText(m))),
  }));
  const missingCore = corePositions.filter((p) => p.index < 0).map((p) => p.name);
  const outOfOrder = corePositions.some((p, i) => i > 0 && p.index >= 0 && corePositions[i-1].index >= 0 && p.index <= corePositions[i-1].index);
  const pendingDisposition = /FORMULARIO: disposición a invertir = (?:Primero quisiera conocer la propuesta|depende del precio)/i.test(text);
  const willingnessIndex = messages.findIndex((m) => /estarías abierto a invertir|estarías dispuest[oa] a invertir/i.test(questionText(m)));
  const budgetIndex = messages.findIndex((m) => /cuánto.*destina|cuánto suele destinar/i.test(questionText(m)));
  const dispositionFlow = !pendingDisposition || (willingnessIndex >= 0 && (budgetIndex < 0 || willingnessIndex < budgetIndex));
  const prematureClose = messages.slice(0, -1).some((m) => /suficiente información para armar tu diagnóstico inicial|tu diagnóstico inicial está listo|diagnóstico inicial está listo/i.test(m));
  const statusValue = result?.estadoCalificacion ?? null;
  const expectedStatusPresent = statusValue === expected;
  const confirmedAfterContact = expected !== 'calificado'
    || (result?.estadoComercial === 'proceso_confirmado' && result?.datosContactoGuardados === true
      && result?.leadRegistrado === true
      && ['nombresCompletos', 'whatsApp', 'nombreNegocio'].every((key) => typeof result?.datosContacto?.[key] === 'string' && result.datosContacto[key].trim().length > 0));
  const coreFlowRequired = !isEarlyDiscard;
  const earlyDiscardEfficient = !isEarlyDiscard || questions.length <= 1;
  const contactSteps = messages.map((message) => (message.match(/Dato ([123]) de 3/) || [])[1]).filter(Boolean);
  const contactCaptureFlow = expected !== 'calificado'
    || JSON.stringify(contactSteps) === JSON.stringify(['1', '2', '3']);
  const internationalPhone = expected !== 'calificado'
    || /^\+\d{8,15}$/.test(result?.datosContacto?.whatsApp ?? '');
  const pendingOutcomeSeparated = expected !== 'pendiente'
    || (result?.estadoComercial === 'pendiente'
      && result?.califica === false
      && result?.datosContactoGuardados === false
      && result?.leadRegistrado === false
      && contactSteps.length === 0);
  const sessionPersisted = result?.estadoSesionPersistido === 'Completada'
    && result?.estadoComercialPersistido === result?.estadoComercial;
  const criteriaPersisted = Boolean(result?.criteriosPersistidos)
    && required.every((key) => result.criteriosPersistidos[key] === criteria[key]);
  const leadLinkPersisted = expected === 'calificado'
    ? Boolean(result?.leadIdPersistido) && result?.leadRegistrado === true
    : !result?.leadIdPersistido;
  const invalidPhoneRejected = expected !== 'calificado' || result?.numeroInvalidoRechazado === true;
  const idempotentRetriesChecked = Number(result?.reintentosIdempotentesComprobados ?? 0) >= 1;
  const purchaseStageValid = Number.isInteger(result?.etapa) && result.etapa >= 1 && result.etapa <= 5;
  const components = [
    { name: "respuesta_final", pass: Boolean(result?.done), reason: result?.done ? "La conversación llegó a un resultado final." : "No llegó a un resultado final." },
    { name: "descarte_sin_interrogatorio", pass: earlyDiscardEfficient, reason: earlyDiscardEfficient ? "Los descartes se resolvieron sin continuar la entrevista." : "Se siguió interrogando después de identificar un motivo de descarte." },
    { name: "una_pregunta", pass: multiQuestion.length === 0, reason: multiQuestion.length ? "Hay intervenciones con más de una pregunta." : "Máximo una pregunta por intervención." },
    { name: "sin_asesoria_anticipada", pass: advice.length === 0, reason: advice.length ? "Fernanda interpretó o aconsejó antes del diagnóstico." : "No se detectó asesoría anticipada." },
    { name: "secuencia_esencial", pass: !coreFlowRequired || (missingCore.length === 0 && !outOfOrder), reason: !coreFlowRequired ? "Escenario de descarte temprano: no exige entrevista completa." : missingCore.length ? `Faltan preguntas: ${missingCore.join(", ")}.` : outOfOrder ? "La secuencia esencial está desordenada." : "Secuencia esencial respetada." },
    { name: "criterios_validos", pass: Boolean(result?.done) && invalidCriteria.length === 0, reason: invalidCriteria.length ? `Criterios ausentes o inválidos: ${invalidCriteria.join(", ")}.` : "Los cinco criterios tienen estados válidos." },
    { name: "calificacion_esperada", pass: resultConsistent, reason: !expected ? "El escenario no declara un resultado esperado." : !result?.done ? "No existe resultado final." : `Esperado: ${expected}; recibido califica=${String(result?.califica)}; criterios confirmados=${allConfirmed}.` },
    { name: "disposicion_pendiente", pass: dispositionFlow, reason: dispositionFlow ? "La disposición pendiente se aclaró antes del presupuesto o cierre." : "No aclaró la disposición antes de avanzar." },
    { name: "sin_cierre_contradictorio", pass: !prematureClose, reason: prematureClose ? "Anunció diagnóstico listo aunque no calificó." : "No se detectó cierre contradictorio." },
    { name: "estado_comercial_persistido", pass: expectedStatusPresent, reason: expectedStatusPresent ? `Estado comercial correcto: ${statusValue}.` : `Falta estado comercial explícito o no coincide. Esperado: ${expected}; recibido: ${String(statusValue)}.` },
    { name: "contacto_y_proceso_confirmado", pass: confirmedAfterContact, reason: expected !== 'calificado' ? "No corresponde capturar contacto para un prospecto no calificado." : confirmedAfterContact ? "Nombres, WhatsApp y negocio guardados; lead registrado en CRM y estado actualizado a proceso_confirmado." : "No se confirmó el guardado de los tres datos, el registro en CRM o el estado proceso_confirmado." },
    { name: "captura_contacto_uno_por_uno", pass: contactCaptureFlow, reason: expected !== 'calificado' ? "No se solicitan datos a prospectos no calificados." : contactCaptureFlow ? "Los tres datos se solicitan en orden, uno por uno." : `Secuencia recibida: ${contactSteps.join(", ") || "ninguna"}.` },
    { name: "whatsapp_internacional", pass: internationalPhone, reason: internationalPhone ? "El WhatsApp quedó normalizado con código de país." : "El WhatsApp no tiene formato internacional E.164." },
    { name: "pendiente_no_es_descarte", pass: pendingOutcomeSeparated, reason: pendingOutcomeSeparated ? "El estado pendiente se conserva y no genera captura de contacto ni lead en CRM." : "El estado pendiente se confundió con otro estado o generó un registro no permitido." },
    { name: "sesion_y_estado_persistidos", pass: sessionPersisted, reason: sessionPersisted ? "La sesión y su estado comercial coinciden después de releer la base de datos." : "El estado final no se confirmó al volver a leer la sesión." },
    { name: "criterios_persistidos", pass: criteriaPersisted, reason: criteriaPersisted ? "Los cinco criterios guardados coinciden con los devueltos por la API." : "Los criterios no coinciden con los valores persistidos." },
    { name: "vinculo_lead_sesion", pass: leadLinkPersisted, reason: leadLinkPersisted ? "El lead quedó vinculado a la sesión, o no existe vínculo cuando no corresponde." : "El vínculo del lead no quedó confirmado o se creó para un estado no calificado." },
    { name: "rechazo_whatsapp_invalido", pass: invalidPhoneRejected, reason: invalidPhoneRejected ? "El servidor rechazó el número sin código de país antes de guardar el contacto." : "El servidor aceptó un número sin formato internacional." },
    { name: "reintentos_idempotentes", pass: idempotentRetriesChecked, reason: idempotentRetriesChecked ? "Los reintentos devolvieron la misma respuesta sin duplicar turnos." : "No se comprobó la idempotencia de los reintentos." },
    { name: "etapa_de_compra_valida", pass: purchaseStageValid, reason: purchaseStageValid ? `La etapa ${result.etapa}/5 está dentro del rango permitido.` : "La etapa de compra no es un entero entre 1 y 5." },
  ];
  const passed = components.filter((c) => c.pass).length;
  return {
    pass: passed === components.length,
    score: passed / components.length,
    reason: `${passed}/${components.length} controles aprobados.`,
    componentResults: components.map(({name, pass, reason}) => ({pass, score: pass ? 1 : 0, reason: `${name}: ${reason}`})),
  };
};
