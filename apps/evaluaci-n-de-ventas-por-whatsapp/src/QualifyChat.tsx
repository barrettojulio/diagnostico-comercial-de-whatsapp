import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Loader2, Send, ThumbsDown, ThumbsUp } from 'lucide-react';
import { qualifyChat, type QualifyChatOutputType } from './functions/qualifyChat.functions';
import { createSession, type CreateSessionOutputType } from './functions/createSession.functions';
import { saveLeadDetails } from './functions/saveLeadDetails.functions';

export type QualificationProfile = NonNullable<QualifyChatOutputType['perfil']>;
export type SystemLevel = NonNullable<QualificationProfile['nivelRecomendado']>;
export const SYSTEM_LEVEL_LABELS: Record<SystemLevel, string> = {
  whatsapp_business: 'WhatsApp Business bien organizado',
  crm_whatsapp: 'CRM conectado a WhatsApp',
  tienda_online: 'Tienda online',
};
export const SECTOR_LABELS: Record<QualificationProfile['sector'], string> = {
  productos_online: 'Vende productos físicos online',
  productos_local_quiere_online: 'Vende productos en local y quiere empezar online',
  productos_local_sin_interes: 'Vende productos en local sin interés online',
  servicios: 'Servicios',
  bienes_raices: 'Bienes raíces',
  software_digital: 'Software o productos digitales',
  otro: 'Otro sector no elegible',
  no_claro: 'Sector no claro',
};
export const SUPPLEMENTAL_SERVICE_LABELS: Record<string, string> = {
  asesoria_conversion: 'Asesoría de conversión',
  capacitacion: 'Capacitación del equipo',
  publicidad_medicion: 'Revisión de publicidad y medición',
  automatizacion: 'Automatización de seguimiento',
};
export const formatQualificationProfile = (profile: QualificationProfile) => [
  `Sector: ${SECTOR_LABELS[profile.sector]}`,
  `Niveles actuales: ${profile.nivelesActuales.map((level) => SYSTEM_LEVEL_LABELS[level]).join(', ') || 'No confirmados'}`,
  `Nivel recomendado: ${profile.nivelRecomendado ? SYSTEM_LEVEL_LABELS[profile.nivelRecomendado] : 'No aplica'}`,
  `Plataforma: ${profile.plataforma || 'No informada'}; CRM: ${profile.crm || 'No informado'}`,
  `Publicidad: ${profile.inversionPublicidad || 'No informada'}; presupuesto para mejoras: ${profile.presupuestoMejoras || 'No informado'}; conoce costo por compra: ${profile.conoceCostoPorCompra}; costo reportado: ${profile.costoPorCompra || 'No informado'}; Meta muestra compras atribuidas: ${profile.metaMuestraCompras}`,
  `Calificación: problema ${profile.problemaComercial ? 'sí' : 'no'}, disposición a invertir ${profile.disposicionAInvertir ? 'sí' : 'no'}, autoridad ${profile.autoridad ? 'sí' : 'no'}, urgencia ${profile.urgencia ? 'sí' : 'no'}`,
  `Motivo: ${profile.motivoCalificacion}`,
  `Complementos: ${(profile.serviciosComplementarios ?? []).map((service) => SUPPLEMENTAL_SERVICE_LABELS[service]).join(', ') || 'Ninguno'}`,
].join('\n');

export type ChatResult = {
  etapaDeCompra: number;
  califica: boolean;
  conversacionDelChat: string;
  diagnostico: string[];
  recomendaciones: { servicio: string; prioridad: number; problema: string; evidencia: string; objetivo: string }[];
  resumenDelLead?: string;
  perfil: QualificationProfile;
  sessionId: string;
  token: string;
  datosContacto: { nombresCompletos: string; whatsApp: string; nombreNegocio: string };
};

type Msg = { role: 'user' | 'assistant'; content: string };
const PREPARATION_STEPS = ['Analizando tu proceso comercial…', 'Identificando oportunidades de mejora…', 'Organizando los hallazgos y la recomendación…'];
type ResponseFeedback = 'like' | 'dislike';
const isYesNoQuestion = (content: string) => {
  const question = content.match(/¿([^?]+)\?/u)?.[1]?.trim();
  if (!question || /\s+o\s+/iu.test(question)) return false;
  return /^(?:sabes|conoces|tienes|usas|utilizas|vendes|inviertes|puedes|quieres|planeas|estás|has|hay|existe|cuentas con|te interesa|te gustaría)\b/iu.test(question);
};

export default function QualifyChat({ initialContext, onDone, onContinue, onDiscard, formAnswers }: { initialContext: string; onDone: (r: ChatResult) => void; onContinue: () => void; onDiscard: () => void; formAnswers: Record<string, string> }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(true);
  const [finished, setFinished] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [finishingDiscard, setFinishingDiscard] = useState(false);
  const [preparationStep, setPreparationStep] = useState(0);
  const [completedResult, setCompletedResult] = useState<ChatResult | null>(null);
  const [text, setText] = useState('');
  const [requestError, setRequestError] = useState(false);
  const [responseFeedback, setResponseFeedback] = useState<Record<number, ResponseFeedback>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const responseFeedbackRef = useRef<Record<number, ResponseFeedback>>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionStartAttempt, setSessionStartAttempt] = useState(0);
  const [contactCaptureStep, setContactCaptureStep] = useState<0 | 1 | 2 | null>(null);
  const [contactCaptureValue, setContactCaptureValue] = useState('');
  const [savingContactDetails, setSavingContactDetails] = useState(false);
  const [leadDetails, setLeadDetails] = useState({ nombresCompletos: '', whatsApp: '', nombreNegocio: '' });

  const ask = async (
    userResponse: string,
    sid: string | undefined,
    tkn: string | undefined,
    historyBeforeReply: Msg[],
  ) => {
    const effectiveSessionId = sid ?? sessionId;
    const effectiveToken = tkn ?? token;
    if (!effectiveSessionId || !effectiveToken) {
      setRequestError(true);
      return;
    }
    setTyping(true);
    setRequestError(false);
    try {
      const r = await qualifyChat({ data: {
        sessionId: effectiveSessionId,
        token: effectiveToken,
        userResponse,
      } });
      let perfil: QualificationProfile | undefined;
      if (r.done) {
        if (!r.perfil) throw new Error('El chat no devolvió el perfil de calificación.');
        perfil = r.perfil;
      }
      const all: Msg[] = [...historyBeforeReply, { role: 'assistant', content: r.reply }];
      setMsgs(all);
      if (r.done && perfil) {
        setFinished(true);
        const etapa = r.etapa ?? 1;
        const transcript = all.map((message, index) => {
          const speaker = message.role === 'assistant' ? 'Fernanda' : 'Cliente';
          const feedback = responseFeedbackRef.current[index];
          const feedbackNote = feedback
            ? `\n[Feedback del cliente: ${feedback === 'like' ? 'útil' : 'no útil'}]`
            : '';
          return `${speaker}: ${message.content}${feedbackNote}`;
        }).join('\n');
        const result: ChatResult = {
          etapaDeCompra: etapa,
          califica: r.califica ?? false,
          conversacionDelChat: `${initialContext}\n\n${transcript}`,
          diagnostico: r.diagnostico ?? [],
          recomendaciones: r.recomendaciones ?? [],
          resumenDelLead: r.resumen,
          perfil,
          sessionId: r.sessionId ?? effectiveSessionId,
          token: r.token ?? effectiveToken,
          datosContacto: { nombresCompletos: '', whatsApp: '', nombreNegocio: '' },
        };
        if (!result.califica) {
          setFinishingDiscard(true);
          await new Promise((resolve) => setTimeout(resolve, 2200));
          onDiscard();
          return;
        }
        const contactPrompt = 'Antes de generar tu diagnóstico, ayúdame con tu nombre y apellido.';
        const contactMessages: Msg[] = [...historyBeforeReply, { role: 'assistant', content: contactPrompt }];
        const contactTranscript = contactMessages.map((message) => `${message.role === 'assistant' ? 'Fernanda' : 'Cliente'}: ${message.content}`).join('\n');
        const qualifiedResult: ChatResult = {
          ...result,
          conversacionDelChat: `${initialContext}\n\n${contactTranscript}`,
        };
        setCompletedResult(qualifiedResult);
        setFinished(true);
        setContactCaptureStep(0);
        setMsgs(contactMessages);
      }
    } catch (error) {
      // Conserva el historial y la respuesta del usuario para que pueda reintentar.
      console.error('Error al consultar el diagnóstico de Fernanda:', error);
      setMsgs(historyBeforeReply);
      setText(userResponse);
      setRequestError(true);
    } finally {
      setTyping(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    const startSession = async () => {
      setTyping(true);
      setRequestError(false);
      try {
        const sessionAnswers = {
          vendePorWhatsApp: formAnswers['vendePorWhatsApp'] ?? '',
          tipoDeWhatsApp: formAnswers['tipoDeWhatsApp'] ?? '',
          comoMuestraProductos: formAnswers['comoMuestraProductos'] ?? '',
          gestionDeConversaciones: formAnswers['gestionDeConversaciones'] ?? '',
          inversionEnPublicidad: formAnswers['inversionEnPublicidad'] ?? '',
          disposicionAInvertir: formAnswers['disposicionAInvertir'] ?? '',
        };
        const res = await createSession({ data: { respuestas: sessionAnswers } });
        if (mounted) {
          setSessionId(res.sessionId);
          setToken(res.token);
          setSessionReady(true);
          setMsgs([]);
          void ask('', res.sessionId, res.token, []);
        }
      } catch (error) {
        console.error('Error al iniciar la sesión del diagnóstico:', error);
        if (mounted) {
          setRequestError(true);
          setTyping(false);
        }
      }
    };
    void startSession();
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formAnswers, sessionStartAttempt]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, typing, preparing, finishingDiscard, preparationStep, completedResult]);

  const send = (message = text) => {
    const t = message.trim();
    if (!t || typing || finished || !sessionReady) return;
    const next: Msg[] = [...msgs, { role: 'user', content: t.slice(0, 1000) }];
    setMsgs(next);
    setText('');
    ask(t, sessionId ?? undefined, token ?? undefined, next);
  };

  const retry = () => {
    if (typing) return;
    if (!sessionReady) {
      // Si falló createSession, vuelve a intentar crear la sesión desde cero.
      setRequestError(false);
      setTyping(true);
      setSessionStartAttempt((attempt) => attempt + 1);
      return;
    }
    const lastUserMessage = [...msgs].reverse().find((message) => message.role === 'user');
    void ask(
      lastUserMessage?.content ?? '',
      sessionId ?? undefined,
      token ?? undefined,
      msgs,
    );
  };

  const submitContactCapture = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = contactCaptureValue.trim();
    if (!value || contactCaptureStep === null || savingContactDetails) return;
    setRequestError(false);

    const keys = ['nombresCompletos', 'whatsApp', 'nombreNegocio'] as const;
    const prompts = [
      '¿Cuál es tu número de WhatsApp, con código de país?',
      '¿Cómo se llama tu negocio?',
    ];
    if (contactCaptureStep === 1 && (value.replace(/\D/g, '').length < 8 || value.replace(/\D/g, '').length > 15)) {
      setMsgs([...msgs, { role: 'assistant', content: 'Revisa el número de WhatsApp e inténtalo nuevamente.' }]);
      return;
    }
    const updatedDetails = { ...leadDetails, [keys[contactCaptureStep]]: value };
    const nextMessages: Msg[] = [...msgs, { role: 'user', content: value }];
    setLeadDetails(updatedDetails);
    setContactCaptureValue('');

    if (contactCaptureStep < 2) {
      nextMessages.push({ role: 'assistant', content: prompts[contactCaptureStep] });
      setMsgs(nextMessages);
      setContactCaptureStep((contactCaptureStep + 1) as 1 | 2);
      return;
    }

    if (!sessionId || !token || !completedResult) {
      setRequestError(true);
      return;
    }

    setSavingContactDetails(true);
    setMsgs(nextMessages);
    try {
      await saveLeadDetails({ data: {
        sessionId,
        token,
        nombresCompletos: updatedDetails.nombresCompletos,
        whatsApp: updatedDetails.whatsApp,
        nombreNegocio: updatedDetails.nombreNegocio,
      } });
      const captureStart = nextMessages.findIndex((message) => message.role === 'assistant' && message.content === 'Antes de generar tu diagnóstico, ayúdame con tu nombre y apellido.');
      const captureTranscript = nextMessages.slice(captureStart).map((message) => `${message.role === 'assistant' ? 'Fernanda' : 'Cliente'}: ${message.content}`).join('\n');
      const finalResult: ChatResult = {
        ...completedResult,
        datosContacto: updatedDetails,
        conversacionDelChat: `${completedResult.conversacionDelChat}\n\n${captureTranscript}`,
      };
      setCompletedResult(finalResult);
      setContactCaptureStep(null);
      setPreparationStep(0);
      setPreparing(true);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      setPreparationStep(1);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      setPreparationStep(2);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      setPreparing(false);
      onDone(finalResult);
    } catch (error) {
      console.error('No se pudieron guardar los datos de contacto del diagnóstico:', error);
      setContactCaptureValue(updatedDetails.nombreNegocio);
      setContactCaptureStep(2);
      setMsgs([...nextMessages, { role: 'assistant', content: 'No pude guardar tus datos. Pulsa enviar para intentarlo nuevamente.' }]);
    } finally {
      setSavingContactDetails(false);
    }
  };

  const lastAssistantMessage = [...msgs].reverse().find((message) => message.role === 'assistant');
  const showQuickReplies = !finished && !typing && lastAssistantMessage && isYesNoQuestion(lastAssistantMessage.content);
  const rateResponse = (index: number, feedback: ResponseFeedback) => {
    const updatedFeedback = { ...responseFeedbackRef.current, [index]: feedback };
    responseFeedbackRef.current = updatedFeedback;
    setResponseFeedback(updatedFeedback);
  };

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="flex items-center gap-3 border-b bg-foreground px-4 py-3 text-background">
          <motion.span
            className="relative flex h-9 w-9 items-center justify-center rounded-full bg-rose-200 text-rose-800"
            animate={{ y: [0, -2, 0], rotate: typing ? [0, -3, 3, 0] : 0 }}
            transition={{ duration: typing ? 0.8 : 2, repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
          >
            <Bot className="h-5 w-5" />
          </motion.span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Fernanda</p>
            <p className="text-xs opacity-80">Diagnóstico personalizado</p>
          </div>
          <span className="inline-flex items-center gap-1 text-right text-xs opacity-80" role="status" aria-live="polite">
            {contactCaptureStep !== null
              ? 'Datos para tu diagnóstico'
              : finishingDiscard
              ? <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Finalizando conversación</>
              : preparing
              ? <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Preparando diagnóstico</>
              : typing
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />Pensando…</>
                : finished
                  ? 'Diagnóstico listo'
                : <><motion.span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" animate={{ opacity: [0.35, 1, 0.35], scale: [0.85, 1.15, 0.85] }} transition={{ duration: 1.2, repeat: Infinity }} />Esperando respuesta</>}
          </span>
        </div>
        <div
          className="flex max-h-[560px] min-h-[300px] flex-col gap-2 overflow-y-auto bg-background/60 p-4"
          role="log"
          aria-label="Conversación con Fernanda"
          aria-live="polite"
          aria-relevant="additions"
        >
          <AnimatePresence initial={false}>
            {msgs.map((m, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className={`flex max-w-[85%] flex-col ${m.role === 'assistant' ? 'self-start' : 'self-end'}`}>
                <div className={`whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === 'assistant' ? 'rounded-tl-sm bg-card text-foreground shadow-sm' : 'rounded-tr-sm bg-primary text-primary-foreground'}`}>
                  {m.content}
                </div>
                {m.role === 'assistant' && (
                  <div className="mt-1 flex items-center gap-1 self-start">
                    <span className="sr-only">Valora esta respuesta:</span>
                    <button
                      type="button"
                      onClick={() => rateResponse(i, 'like')}
                      aria-label="Me gustó esta respuesta"
                      aria-pressed={responseFeedback[i] === 'like'}
                      className={`rounded-md p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${responseFeedback[i] === 'like' ? 'text-primary' : 'text-muted-foreground hover:text-primary'}`}
                    >
                      <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => rateResponse(i, 'dislike')}
                      aria-label="No me gustó esta respuesta"
                      aria-pressed={responseFeedback[i] === 'dislike'}
                      className={`rounded-md p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${responseFeedback[i] === 'dislike' ? 'text-destructive' : 'text-muted-foreground hover:text-destructive'}`}
                    >
                      <ThumbsDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          {finishingDiscard && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 self-start rounded-2xl rounded-tl-sm bg-card px-3.5 py-3 text-sm text-muted-foreground shadow-sm" role="status" aria-live="polite">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Finalizando conversación…
            </motion.div>
          )}
          {preparing && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="w-[92%] self-start rounded-2xl rounded-tl-sm bg-card p-4 shadow-sm" role="status" aria-live="polite">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium"><Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />{PREPARATION_STEPS[preparationStep]}</div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-label={`Etapa ${preparationStep + 1} de 3`}><motion.div className="h-full rounded-full bg-primary" initial={{ width: '0%' }} animate={{ width: `${((preparationStep + 1) / PREPARATION_STEPS.length) * 100}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} /></div>
              <p className="mt-2 text-xs text-muted-foreground">Estamos revisando tus respuestas para preparar una orientación clara.</p>
            </motion.div>
          )}
          {completedResult && !preparing && contactCaptureStep === null && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="w-[95%] self-start rounded-2xl rounded-tl-sm border bg-card p-4 shadow-sm">
              <p className="mb-2 flex items-center gap-2 font-semibold"><Bot className="h-4 w-4 text-primary" />Diagnóstico comercial inicial</p>
              <p className="mb-4 text-sm leading-relaxed text-muted-foreground">A partir de tus respuestas, estos son los problemas que identifico y el orden en que conviene abordarlos.</p>
              <ol className="space-y-3">
                {completedResult.diagnostico.map((item, index) => (
                  <li key={index} className="rounded-xl border bg-background p-3 text-sm leading-relaxed">
                    <p className="mb-1 font-semibold">Prioridad {index + 1}</p>
                    <p className="whitespace-pre-wrap">{item.replace(/^PRIORIDAD\s*\d+\s*[—-]\s*/i, '')}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-4 space-y-3">
                <p className="text-sm font-semibold">Soluciones que conviene evaluar</p>
                {completedResult.recomendaciones.length > 0 ? [...completedResult.recomendaciones].sort((a, b) => a.prioridad - b.prioridad).map((rec, index) => {
                  const labels: Record<string, string> = {
                    whatsapp_business: 'Optimización de WhatsApp Business',
                    crm_whatsapp: 'Implementación de CRM',
                    tienda_online: 'Tienda online',
                    publicidad_medicion: 'Publicidad y medición',
                    asesoria_conversion: 'Optimización de conversión',
                    automatizacion: 'Automatización de seguimiento',
                    capacitacion: 'Capacitación comercial',
                  };
                  return (
                    <div key={rec.servicio + index} className="rounded-xl bg-muted/50 p-3 text-sm">
                      <p className="font-semibold">{index + 1}. {labels[rec.servicio] ?? rec.servicio}</p>
                      <p className="mt-1">{rec.problema}</p>
                      <p className="mt-1 text-muted-foreground"><strong>Evidencia:</strong> {rec.evidencia}</p>
                      <p className="mt-1 text-muted-foreground"><strong>Objetivo:</strong> {rec.objetivo}</p>
                    </div>
                  );
                }) : <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">Con la información disponible todavía no hay evidencia suficiente para recomendar un servicio específico. Primero habría que profundizar en los puntos señalados.</p>}
              </div>
              {completedResult.califica && <button type="button" onClick={onContinue} className="mt-4 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90">Quiero una asesoría</button>}
              
            </motion.div>
          )}
          {typing && !preparing && (
            <div className="flex gap-1 self-start rounded-2xl rounded-tl-sm bg-card px-3.5 py-3 shadow-sm" aria-label="El asistente está preparando una respuesta">
              {[0, 1, 2].map((d) => (
                <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-muted-foreground" aria-hidden="true"
                  animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }} />
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>
        {contactCaptureStep !== null && (
          <form onSubmit={submitContactCapture} className="flex items-end gap-2 border-t p-3">
            <label className="sr-only" htmlFor="diagnostic-contact-input">
              {contactCaptureStep === 0 ? 'Tu nombre y apellido' : contactCaptureStep === 1 ? 'Tu número de WhatsApp' : 'Nombre de tu negocio'}
            </label>
            <textarea
              id="diagnostic-contact-input"
              value={contactCaptureValue}
              onChange={(e) => setContactCaptureValue(e.target.value)}
              maxLength={contactCaptureStep === 1 ? 30 : 150}
              rows={1}
              placeholder={contactCaptureStep === 0 ? 'Tu nombre y apellido…' : contactCaptureStep === 1 ? 'Tu número de WhatsApp…' : 'Nombre de tu negocio…'}
              disabled={savingContactDetails}
              className="max-h-28 min-h-11 flex-1 resize-y rounded-2xl border border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
            />
            <button type="submit" disabled={savingContactDetails || !contactCaptureValue.trim()} aria-label="Continuar"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40">
              {savingContactDetails ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>
        )}
        {requestError && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-destructive/5 px-4 py-3 text-sm" role="alert">
            <span>No pude obtener una respuesta. Inténtalo de nuevo.</span>
            <button type="button" onClick={retry} disabled={typing} className="font-medium text-primary underline underline-offset-4 disabled:opacity-50">
              Reintentar
            </button>
          </div>
        )}
        {showQuickReplies && (
          <div className="flex flex-wrap gap-2 border-t px-3 py-3" role="group" aria-label="Respuestas rápidas">
            {['Sí', 'No', 'No lo sé'].map((reply) => (
              <button key={reply} type="button" onClick={() => send(reply)} className="rounded-full border border-primary/30 bg-background px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {reply}
              </button>
            ))}
          </div>
        )}
        {!finished && (
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="border-t p-3">
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor="diagnostic-chat-input">Tu respuesta</label>
              <textarea
                id="diagnostic-chat-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={1000}
                rows={1}
                placeholder="Escribe tu respuesta…"
                disabled={typing}
                className="max-h-28 min-h-11 flex-1 resize-y rounded-2xl border border-border bg-card px-4 py-3 text-sm outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60"
              />
              <button type="submit" disabled={typing || !text.trim()} aria-label="Enviar respuesta"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-40">
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-1.5 flex justify-between gap-2 px-1 text-[11px] text-muted-foreground">
              <span className="ml-auto" aria-live="off">{text.length}/1000</span>
            </div>
          </form>
        )}
    </div>
  );
}
