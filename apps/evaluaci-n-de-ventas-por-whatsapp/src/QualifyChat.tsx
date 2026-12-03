import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, CheckCircle2, Circle, Loader2, Send, ThumbsDown, ThumbsUp, XCircle } from 'lucide-react';
import { qualifyChat, type QualifyChatOutputType } from './functions/qualifyChat.functions';
import { createSession, type CreateSessionOutputType } from './functions/createSession.functions';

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
  resumenDelLead?: string;
  perfil: QualificationProfile;
  sessionId: string;
  token: string;
};

type Msg = { role: 'user' | 'assistant'; content: string };
type CriterionState = 'pendiente' | 'confirmado' | 'no_cumple';
type Criteria = Record<'sector' | 'problemaComercial' | 'disposicionAInvertir' | 'autoridad' | 'urgencia', CriterionState>;
const CRITERIA_LABELS: Record<keyof Criteria, string> = { sector: 'Sector elegible', problemaComercial: 'Problema comercial', disposicionAInvertir: 'Disposición a invertir', autoridad: 'Decisión de compra', urgencia: 'Prioridad de solución' };
const EMPTY_CRITERIA: Criteria = { sector: 'pendiente', problemaComercial: 'pendiente', disposicionAInvertir: 'pendiente', autoridad: 'pendiente', urgencia: 'pendiente' };
const PREPARATION_STEPS = ['Analizando tu proceso comercial…', 'Identificando oportunidades de mejora…', 'Organizando los hallazgos y la recomendación…'];
type ResponseFeedback = 'like' | 'dislike';
const isYesNoQuestion = (content: string) => {
  const question = content.match(/¿([^?]+)\?/u)?.[1]?.trim();
  if (!question || /\s+o\s+/iu.test(question)) return false;
  return /^(?:sabes|conoces|tienes|usas|utilizas|vendes|inviertes|puedes|quieres|planeas|estás|has|hay|existe|cuentas con|te interesa|te gustaría)\b/iu.test(question);
};

export default function QualifyChat({ initialContext, onDone, onContinue, formAnswers }: { initialContext: string; onDone: (r: ChatResult) => void; onContinue: () => void; formAnswers: Record<string, string> }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(true);
  const [finished, setFinished] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [preparationStep, setPreparationStep] = useState(0);
  const [completedResult, setCompletedResult] = useState<ChatResult | null>(null);
  const [criteria, setCriteria] = useState<Criteria>(() => ({ ...EMPTY_CRITERIA, disposicionAInvertir: (formAnswers.disposicionAInvertir ?? '').toLowerCase().includes('estoy dispuesto') ? 'confirmado' : 'pendiente' }));
  const [text, setText] = useState('');
  const [requestError, setRequestError] = useState(false);
  const [responseFeedback, setResponseFeedback] = useState<Record<number, ResponseFeedback>>({});
  const endRef = useRef<HTMLDivElement>(null);
  const responseFeedbackRef = useRef<Record<number, ResponseFeedback>>({});
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [sessionStartAttempt, setSessionStartAttempt] = useState(0);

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
      if (r.criterios) setCriteria((current) => ({ ...current, ...r.criterios }));
      if (r.done && perfil) {
        setFinished(true);
        setPreparing(true);
        setPreparationStep(0);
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
          resumenDelLead: r.resumen,
          perfil,
          sessionId: r.sessionId ?? effectiveSessionId,
          token: r.token ?? effectiveToken,
        };
        setCompletedResult(result);
        if (r.criterios) setCriteria((current) => ({ ...current, ...r.criterios }));
        await new Promise((resolve) => setTimeout(resolve, 1500));
        setPreparationStep(1);
        await new Promise((resolve) => setTimeout(resolve, 1500));
        setPreparationStep(2);
        await new Promise((resolve) => setTimeout(resolve, 1500));
        setPreparing(false);
        onDone(result);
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
  }, [msgs, typing, preparing, preparationStep, completedResult]);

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

  const lastAssistantMessage = [...msgs].reverse().find((message) => message.role === 'assistant');
  const showQuickReplies = !finished && !typing && lastAssistantMessage && isYesNoQuestion(lastAssistantMessage.content);
  const criterionIcon = (status: CriterionState) => status === 'confirmado' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" /> : status === 'no_cumple' ? <XCircle className="h-4 w-4 text-muted-foreground" aria-hidden="true" /> : <Circle className="h-4 w-4 text-muted-foreground/50" aria-hidden="true" />;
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
            {typing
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
          <section className="mb-2 rounded-xl border bg-card p-3" aria-label="Criterios del diagnóstico">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Evaluación en curso</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(Object.keys(CRITERIA_LABELS) as (keyof Criteria)[]).map((key) => (
                <div key={key} className="flex items-center gap-2 text-xs">{criterionIcon(criteria[key])}<span className={criteria[key] === 'confirmado' ? 'text-foreground' : 'text-muted-foreground'}>{CRITERIA_LABELS[key]}</span></div>
              ))}
            </div>
          </section>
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
          {preparing && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="w-[92%] self-start rounded-2xl rounded-tl-sm bg-card p-4 shadow-sm" role="status" aria-live="polite">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium"><Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />{PREPARATION_STEPS[preparationStep]}</div>
              <div className="h-2 overflow-hidden rounded-full bg-muted"><motion.div className="h-full w-1/3 rounded-full bg-primary" animate={{ x: ['0%', '200%', '0%'] }} transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }} /></div>
              <p className="mt-2 text-xs text-muted-foreground">Estamos revisando tus respuestas para preparar una orientación clara.</p>
            </motion.div>
          )}
          {completedResult && !preparing && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="w-[95%] self-start rounded-2xl rounded-tl-sm border bg-card p-4 shadow-sm">
              <p className="mb-3 flex items-center gap-2 font-semibold"><Bot className="h-4 w-4 text-primary" />Tu diagnóstico comercial inicial</p>
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">{completedResult.diagnostico.map((item, index) => <li key={index}>{item}</li>)}</ol>
              <div className="mt-4 space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
                <p><strong>Lo que identificamos:</strong> {completedResult.perfil.nivelesActuales.map((level) => SYSTEM_LEVEL_LABELS[level]).join(', ') || 'Aún no identificado'}</p>
                <p><strong>Recomendación prioritaria:</strong> {completedResult.perfil.nivelRecomendado ? SYSTEM_LEVEL_LABELS[completedResult.perfil.nivelRecomendado] : 'Revisar primero el proceso comercial actual'}</p>
              </div>
              {completedResult.califica && <button type="button" onClick={onContinue} className="mt-4 w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90">Continuar con la asesoría</button>}
              {!completedResult.califica && <p className="mt-4 text-sm text-muted-foreground">Esta orientación te permite identificar qué conviene revisar primero. Por ahora no te recomendaría avanzar a la contratación de la asesoría.</p>}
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
