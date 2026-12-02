import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCircle2, Copy, Lightbulb, Loader2, MessageCircle, Package, RefreshCw } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Progress } from '@project/components/ui/progress';
import { toast } from 'sonner';
import { submitDiagnostico } from './functions/submitDiagnostico.functions';
import QualifyChat, { formatQualificationProfile, type ChatResult } from './QualifyChat';
import ContactForm, { type Contact } from './ContactForm';
import { QUESTIONS, type FieldKey } from './questions';
import { Booking, DiagnosisResult, TIPS } from './Steps';

type Answers = Partial<Record<FieldKey, string>>;

// Google Tag Manager
const GTM_ID = 'GTM-NVJ2FLNP';
const DISCARD_TIP_ICONS = [MessageCircle, Package, RefreshCw];

function installGtm() {
  if (typeof window === 'undefined' || document.getElementById('gtm-script')) return;
  const w = window as unknown as { dataLayer: unknown[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const s = document.createElement('script');
  s.id = 'gtm-script';
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(s);
}

function pushGtmEvent(event: string) {
  const w = window as unknown as { dataLayer: unknown[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ event });
}

function storeGtmUserData(contact: Partial<Contact>) {
  const fullName = contact.nombresCompletos?.trim();
  const email = contact.correo?.trim().toLowerCase();
  const phone = contact.whatsApp?.replace(/[^\d+]/g, '');
  if (!fullName || !email || !phone) {
    console.error('No se pudieron preparar los datos de contacto para GTM: faltan campos requeridos.');
    return;
  }

  const [firstName, ...lastNameParts] = fullName.split(/\s+/);
  const userData: Record<string, string> = { first_name: firstName, email, phone };
  if (lastNameParts.length) userData.last_name = lastNameParts.join(' ');

  try {
    window.sessionStorage.setItem('gtm_user_data', JSON.stringify(userData));
  } catch (error) {
    console.error('No se pudieron guardar los datos de contacto para GTM.', error);
  }
}

if (typeof window !== 'undefined') installGtm();

// Pide a los buscadores que no indexen la app
if (typeof document !== 'undefined' && !document.querySelector('meta[name="robots"]')) {
  const meta = document.createElement('meta');
  meta.name = 'robots';
  meta.content = 'noindex, nofollow';
  document.head.appendChild(meta);
}

function Intro({ onStart, onTestBooking, testBusy, showTestBooking }: { onStart: () => void; onTestBooking: () => void; testBusy: boolean; showTestBooking: boolean }) {
  return (
    <div className="space-y-7">
      <span className="eyebrow">Diagnóstico · Ventas por WhatsApp</span>
      <h1 className="text-[2.5rem] leading-[1.02] tracking-[-0.045em] sm:text-5xl">
        Descubre qué puede estar frenando tus ventas <span className="em-accent">online</span>.
      </h1>
      <p className="max-w-md text-muted-foreground">
        Este diagnóstico está dirigido a negocios que venden productos físicos por internet, ya sea por WhatsApp o chat,
        redes sociales o una tienda online: ropa, calzado, tecnología, ferretería, repuestos, cosmética y artículos para el hogar.
      </p>
      <p className="max-w-md text-muted-foreground">Responde unas preguntas rápidas y recibe un diagnóstico personalizado con las oportunidades de mejora de tu negocio.</p>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border">
        <div className="bg-card p-4">
          <p className="text-3xl font-semibold tracking-[-0.04em]">20+</p>
          <p className="mono-label mt-1 text-muted-foreground">Negocios diagnosticados</p>
        </div>
        <div className="bg-card p-4">
          <p className="text-3xl font-semibold tracking-[-0.04em]">Gratis</p>
          <p className="mono-label mt-1 text-muted-foreground">Sin compromiso</p>
        </div>
      </div>
      <div className="space-y-3">
        <Button data-btn size="lg" onClick={onStart} className="w-full sm:w-auto">
          Hacer mi diagnóstico <ArrowUpRight className="ml-1 h-4 w-4" />
        </Button>
        {showTestBooking && (
          <div className="space-y-2">
            <Button data-btn variant="outline" disabled={testBusy} onClick={onTestBooking} className="w-full sm:w-auto">
              {testBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Probar agenda de Zoom (temporal)
            </Button>
            <p className="max-w-md text-xs text-muted-foreground">
              Crea un registro de prueba. Al elegir un horario, se creará una cita real y se enviará una invitación a ecosslead@gmail.com.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

const QUESTION_PROGRESS_HINTS = [
  'Empecemos por tus ventas',
  'Conozcamos tu WhatsApp',
  'Veamos tus productos',
  'Ahora, tu proceso de pedidos',
  'Hablemos de tus anuncios',
  'Cerramos con tus planes',
];

function Question({ index, value, onSelect }: { index: number; value?: string; onSelect: (v: string) => void }) {
  const q = QUESTIONS[index];
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary"><q.icon className="h-5 w-5" /></span>
        <p className="mono-label font-medium text-primary">Pregunta {index + 1} de {TOTAL} · {QUESTION_PROGRESS_HINTS[index]}</p>
      </div>
      <h2 className="text-[1.75rem] leading-[1.1]">{q.title}<span className="ml-1 text-primary">*</span></h2>
      <div className="space-y-3" role="radiogroup">
        {q.options.map((opt, i) => {
          const selected = value === opt;
          return (
            <button
              key={opt}
              role="radio"
              aria-checked={selected}
              onClick={() => onSelect(opt)}
              className={`flex w-full items-center gap-3 rounded-xl border bg-card px-4 py-3.5 text-left transition-all hover:border-foreground/40 ${
                selected ? 'border-primary bg-accent ring-1 ring-primary' : 'border-border'
              }`}
            >
              <span className={`mono-label flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-medium ${
                selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground'
              }`}>
                {selected ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + i)}
              </span>
              <span className="font-medium tracking-[-0.01em]">{opt}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Done({ booked }: { booked: { start: string; joinUrl: string } | null }) {
  const [copied, setCopied] = useState(false);
  const copyPaymentDetails = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_DETAILS);
      setCopied(true);
      toast.success('Datos bancarios copiados.');
    } catch (error) {
      toast.error(error instanceof Error ? `No se pudieron copiar los datos: ${error.message}` : 'No se pudieron copiar los datos bancarios.');
    }
  };

  return (
    <div className="space-y-4 text-center">
      <CheckCircle2 className="mx-auto h-14 w-14 text-primary" />
      <h2 className="text-2xl">{booked ? '¡Tu reunión de diagnóstico está agendada!' : '¡Gracias por completar el diagnóstico!'}</h2>
      <p className="text-muted-foreground">
        {booked
          ? `Te esperamos el ${new Date(booked.start).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Te envié una invitación a tu correo con el enlace de Zoom.`
          : 'Hemos recibido tus respuestas. Pronto te contactaremos para conversar sobre tu diagnóstico.'}
      </p>
      {booked && (
        <>
          <section className="space-y-3 rounded-xl border bg-card p-4 text-left">
            <h3 className="font-semibold">Inversión del diagnóstico completo: USD 20</h3>
            <p className="text-sm text-muted-foreground">Puedes pagar por transferencia o depósito, o con tarjeta mediante PayPhone. Envía el comprobante para verificar y registrar el pago.</p>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">{PAYMENT_DETAILS}</pre>
            <Button data-btn type="button" variant="outline" className="w-full" onClick={copyPaymentDetails}>
              {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
              {copied ? 'Datos copiados' : 'Copiar datos bancarios'}
            </Button>
            <Button data-btn asChild className="w-full">
              <a href="https://ppls.me/G5IRn2yBXUbWNaxUk5Xw" target="_blank" rel="noopener noreferrer">Pagar con tarjeta (PayPhone) <ArrowUpRight className="ml-2 h-4 w-4" /></a>
            </Button>
            <p className="text-xs text-muted-foreground">Comprobante: ventas@ecosslead.com · 0991619873. Si contratas un servicio dentro de los 7 días posteriores a recibir el informe, los USD 20 se abonan al servicio; luego el abono vence.</p>
          </section>
          <Button data-btn asChild size="lg">
            <a href={booked.joinUrl} target="_blank" rel="noopener noreferrer">
              Entrar a la reunión de Zoom <ArrowUpRight className="ml-2 h-4 w-4" />
            </a>
          </Button>
        </>
      )}
    </div>
  );
}

const PAYMENT_DETAILS = `Produbanco
Tipo: Cuenta corriente
Número de cuenta: 27059114441
Titular: ECOSSLEAD S.A.S.
RUC: 0195163782001
Correo: ventas@ecosslead.com
Celular: 0991619873`;

function Discard() {
  return (
    <div className="mx-auto w-full max-w-lg space-y-6 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary">
        <Lightbulb className="h-7 w-7" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <p className="mono-label text-muted-foreground">POR AHORA, NO SEGUIRÉ CON TU DIAGNÓSTICO</p>
        <h2 className="text-2xl font-semibold">Gracias por responder</h2>
        <p className="text-muted-foreground">
          Por lo que me contaste, quizá este no sea el momento adecuado para ayudarte. Mientras tanto, quiero compartirte algunas ideas prácticas:
        </p>
      </div>
      <section className="space-y-3 text-left">
        <h3 className="font-semibold">Si estuviera en tu lugar, empezaría por aquí</h3>
        <div className="space-y-3">
          {TIPS.map((tip, index) => {
            const TipIcon = DISCARD_TIP_ICONS[index] ?? Lightbulb;
            return (
              <article key={tip} className="flex items-start gap-3 rounded-xl border bg-card p-4 shadow-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                  <TipIcon className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="pt-1 text-sm leading-relaxed text-muted-foreground">{tip}</p>
              </article>
            );
          })}
        </div>
      </section>
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Encontrar más ideas y estrategias en canal de YouTube de Julio.</p>
        <Button data-btn asChild size="lg">
          <a href="https://www.youtube.com/@barrettojulio" target="_blank" rel="noopener noreferrer">
            Ver canal de YouTube <ArrowUpRight className="ml-2 h-4 w-4" />
          </a>
        </Button>
      </div>
    </div>
  );
}

const DISCARD_STEP = QUESTIONS.length + 1;
const CONTACT_STEP = QUESTIONS.length + 2;
const CONSENT_STEP = QUESTIONS.length + 3;
const TOTAL = QUESTIONS.length;
const CHAT_STEP = QUESTIONS.length + 5;
const RESULT_STEP = QUESTIONS.length + 6;
const BOOKING_STEP = QUESTIONS.length + 7;
const SAVE_KEY = 'diag-wa-progress';
const ORIGIN_KEY = 'diag-wa-origen';

// Registra de dónde llega el lead (utm_source / ref / sitio de referencia)
if (typeof window !== 'undefined' && !localStorage.getItem(ORIGIN_KEY)) {
  const q = new URLSearchParams(window.location.search);
  const o = [q.get('utm_source'), q.get('utm_medium'), q.get('utm_campaign')].filter(Boolean).join(' / ') || q.get('ref')
    || (document.referrer ? new URL(document.referrer).hostname : 'directo');
  localStorage.setItem(ORIGIN_KEY, o);
}

const REDIRECT_URL = 'https://juliobarreto.com/formulario-auditoria';

function Consent({ sending, onBack, onSubmit }: { sending: boolean; onBack: () => void; onSubmit: () => void }) {
  return (
    <div className="space-y-5">
      <p className="leading-relaxed text-muted-foreground">
        Se usarán estos datos para preparar tu diagnóstico personalizado. También te enviaremos contenido práctico sobre ventas, marketing y crecimiento para negocios similares al tuyo.
      </p>
      <p className="leading-relaxed text-muted-foreground">
        Al continuar, aceptas que tu nombre, correo y WhatsApp se compartan con Meta y otras plataformas de medición y publicidad configuradas para medir los resultados de las campañas.
      </p>
      <p className="leading-relaxed text-muted-foreground">
        Puedes darte de baja en cualquier momento con un solo clic desde cualquier correo que recibas.
      </p>
      <div className="flex items-center justify-between pt-3">
        <Button data-btn variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
        <Button data-btn disabled={sending} onClick={onSubmit}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Continuar con mi diagnóstico</Button>
      </div>
    </div>
  );
}
export default function App() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } })();
  const resumable = saved && saved.step >= 0 && saved.step < QUESTIONS.length;
  const [step, setStep] = useState<number>(resumable ? saved.step : -1); // -1 intro, QUESTIONS.length = done
  const [answers, setAnswers] = useState<Answers>(resumable ? saved.answers ?? {} : {});
  const [sending, setSending] = useState(false);
  const [contact, setContact] = useState<Contact | null>(null);
  const [chat, setChat] = useState<ChatResult | null>(null);
  const [recordId, setRecordId] = useState('');
  const [booked, setBooked] = useState<{ start: string; joinUrl: string } | null>(null);
  const showTestBooking = true;

  const startTestBooking = async () => {
    setSending(true);
    try {
      const result = await submitDiagnostico({ data: {
        vendePorWhatsApp: 'Sí',
        nombresCompletos: 'Prueba de agenda Zoom',
        correo: 'ecosslead@gmail.com',
        califica: true,
        origen: 'Prueba temporal de agenda Zoom',
      } });
      setRecordId(result.id);
      setStep(BOOKING_STEP);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo preparar la prueba de agenda.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (step >= 0 && step < QUESTIONS.length) localStorage.setItem(SAVE_KEY, JSON.stringify({ step, answers }));
    else if (step !== -1) localStorage.removeItem(SAVE_KEY);
  }, [step, answers]);

  useEffect(() => {
    if (step === DISCARD_STEP) pushGtmEvent('lead_disqualified');
  }, [step]);

  const submit = async (final: Answers & Partial<Contact> & Partial<ChatResult> & { comentariosAdicionales?: string }) => {
    if (final.califica !== true) {
      toast.error('Solo los leads calificados se guardan en el CRM.');
      return;
    }
    setSending(true);
    try {
      const { diagnostico, perfil, ...rest } = final;
      const perfilResumen = perfil ? `PERFIL DE CALIFICACIÓN IA\n${formatQualificationProfile(perfil)}` : undefined;
      const resumenLibre = rest.resumenDelLead?.slice(0, Math.max(0, 2000 - (perfilResumen?.length ?? 0) - 2));
      const resumenDelLead = [resumenLibre, perfilResumen].filter(Boolean).join('\n\n');
      const res = await submitDiagnostico({ data: {
        ...(rest as Required<Answers>),
        califica: true,
        resumenDelLead: resumenDelLead || undefined,
        diagnosticoPersonalizado: diagnostico?.length ? diagnostico.map((d) => `• ${d}`).join('\n') : undefined,
        origen: localStorage.getItem(ORIGIN_KEY) ?? undefined,
      } });
      storeGtmUserData(final);
      pushGtmEvent('qualified_lead');
      setRecordId(res.id);
      setStep(BOOKING_STEP);
    } catch {
      toast.error('No pudimos enviar tus respuestas. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const select = (v: string) => {
    const question = QUESTIONS[step];
    const next = { ...answers, [question.key]: v };
    setAnswers(next);
    const isWhatsAppNo = question.key === 'vendePorWhatsApp' && v === 'No';
    const isNoInvestmentOption = question.key === 'disposicionAInvertir'
      && v === question.options[question.options.length - 1];
    if (isWhatsAppNo || isNoInvestmentOption) setTimeout(() => setStep(DISCARD_STEP), 250);
    else if (step < QUESTIONS.length - 1) setTimeout(goNext, 250);
    else setTimeout(() => setStep(CHAT_STEP), 250);
  };

  const goNext = () => setStep((s) => s + 1);

  const inQuestions = step >= 0 && step < QUESTIONS.length;
  const isLast = step === QUESTIONS.length - 1;
  const chatContext = [
    'CONTEXTO PREVIO DEL FORMULARIO:',
    ...QUESTIONS.map((q) => `${q.title} Respuesta: ${answers[q.key] ?? 'No respondida'}`),
  ].join('\n');

  return (
    <div className="min-h-screen bg-background">
      {inQuestions && <Progress value={((step + 1) / TOTAL) * 100} className="h-1 rounded-none" />}
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5 py-10">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.25 }}>
            {step === -1 && <Intro onStart={() => { pushGtmEvent('form_start'); setStep(0); }} onTestBooking={startTestBooking} testBusy={sending} showTestBooking={showTestBooking} />}
            {inQuestions && <Question index={step} value={answers[QUESTIONS[step].key]} onSelect={select} />}
            {step === QUESTIONS.length && <Done booked={booked} />}
            {step === DISCARD_STEP && <Discard />}
            {step === CHAT_STEP && (
              <QualifyChat
                initialContext={chatContext}
                onDone={(result) => {
                  setChat(result);
                  if (result.califica) setStep(result.diagnostico.length ? RESULT_STEP : CONTACT_STEP);
                  else setStep(DISCARD_STEP);
                }}
              />
            )}
            {step === RESULT_STEP && chat && <DiagnosisResult items={chat.diagnostico} profile={chat.perfil} onNext={() => setStep(CONTACT_STEP)} />}
            {step === BOOKING_STEP && <Booking recordId={recordId} fallbackUrl={REDIRECT_URL} onBooked={(iso, joinUrl) => { setBooked({ start: iso, joinUrl }); setStep(QUESTIONS.length); }} />}
            {step === CONSENT_STEP && (
              <Consent
                sending={sending}
                onBack={() => setStep(CONTACT_STEP)}
                onSubmit={() => {
                  if (!chat?.califica) {
                    setStep(DISCARD_STEP);
                    return;
                  }
                  submit({ ...answers, ...contact, ...chat, califica: true });
                }}
              />
            )}
            {step === CONTACT_STEP && (
              <ContactForm initial={contact} sending={sending} onBack={() => setStep(RESULT_STEP)} onSubmit={(c) => { setContact(c); setStep(CONSENT_STEP); }} />
            )}
          </motion.div>
        </AnimatePresence>
        {inQuestions && (
          <div className="mt-8 flex items-center justify-between">
            <Button data-btn variant="ghost" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Atrás
            </Button>
            {isLast ? (
              <Button data-btn disabled={!answers[QUESTIONS[step].key] || sending}
                onClick={() => setStep(CHAT_STEP)}>
                Siguiente
              </Button>
            ) : (
              <Button data-btn variant="outline" disabled={!answers[QUESTIONS[step].key]} onClick={goNext}>
                Siguiente <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
