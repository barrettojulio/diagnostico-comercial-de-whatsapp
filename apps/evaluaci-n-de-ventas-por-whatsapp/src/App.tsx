import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Lightbulb, Loader2, MessageCircle, Package, RefreshCw } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Progress } from '@project/components/ui/progress';
import { toast } from 'sonner';
import { submitDiagnostico } from './functions/submitDiagnostico.functions';
import { saveLeadDetails } from './functions/saveLeadDetails.functions';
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

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <div className="space-y-7">
      <span className="eyebrow">Diagnóstico · Ventas por WhatsApp</span>
      <h1 className="text-[2.5rem] leading-[1.02] tracking-[-0.045em] sm:text-5xl">
        Te mostraré qué puede estar frenando tus ventas <span className="em-accent">online</span>.
      </h1>
      <p className="max-w-md text-muted-foreground">
        En Ecoss Lead ayudamos a negocios que venden productos físicos por internet, ya sea por WhatsApp o chat,
        redes sociales o una tienda online: ropa, calzado, tecnología, ferretería, repuestos, cosmética y artículos para el hogar.
      </p>
      <p className="max-w-md text-muted-foreground">Fernanda, asistente virtual de Ecoss Lead, te hará algunas preguntas para comprender tu proceso comercial y preparar un diagnóstico inicial.</p>
      <div className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border bg-border">
        <div className="flex min-h-[7.5rem] min-w-0 flex-col justify-center bg-card p-3 sm:min-h-[8rem] sm:p-4">
          <p className="text-2xl font-semibold leading-tight tracking-[-0.04em] sm:text-3xl">20+</p>
          <p className="mono-label mt-1 text-muted-foreground">Negocios diagnosticados</p>
        </div>
        <div className="flex min-h-[7.5rem] min-w-0 flex-col justify-center bg-card p-3 sm:min-h-[8rem] sm:p-4">
          <p className="text-2xl font-semibold leading-tight tracking-[-0.04em] sm:text-3xl">Sin costo</p>
          <p className="mono-label mt-1 text-muted-foreground">Diagnóstico inicial</p>
        </div>
        <div className="flex min-h-[7.5rem] min-w-0 flex-col justify-center bg-card p-3 sm:min-h-[8rem] sm:p-4">
          <p className="text-2xl font-semibold leading-tight tracking-[-0.04em] sm:text-3xl">USD 25</p>
          <p className="mono-label mt-1 text-muted-foreground">Asesoría + Diagnóstico</p>
        </div>
      </div>
      <div className="space-y-3">
        <Button data-btn size="lg" onClick={onStart} className="w-full sm:w-auto">
          Empezar mi diagnóstico <ArrowUpRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

const QUESTION_PROGRESS_HINTS = [
  'Empezaré por tus ventas',
  'Te preguntaré por WhatsApp',
  'Te preguntaré por tus productos',
  'Revisaré tu proceso de pedidos',
  'Te preguntaré por tus anuncios',
  'Terminaré con tus planes',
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

function Discard() {
  return (
    <div className="mx-auto w-full max-w-lg space-y-6 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary">
        <Lightbulb className="h-7 w-7" aria-hidden="true" />
      </div>
      <div className="space-y-2">
        <p className="mono-label text-muted-foreground">POR AHORA, NO CONTINUARÉ CON TU DIAGNÓSTICO</p>
        <h2 className="text-2xl font-semibold">Gracias por responder</h2>
        <p className="text-muted-foreground">
          Por tus respuestas, por ahora no se cumplen las condiciones necesarias para realizar el diagnóstico comercial inicial. Estas ideas pueden ayudarte a preparar tu proceso de ventas para dar ese siguiente paso:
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
        <p className="text-sm text-muted-foreground">También comparto ideas y estrategias prácticas en YouTube.</p>
        <Button data-btn asChild size="lg">
          <a href="https://www.youtube.com/@barrettojulio" target="_blank" rel="noopener noreferrer">
            Ver más ideas <ArrowUpRight className="ml-2 h-4 w-4" />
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


function Consent({ sending, onBack, onSubmit }: { sending: boolean; onBack: () => void; onSubmit: () => void }) {
  return (
    <div className="space-y-5">
      <p className="leading-relaxed text-muted-foreground">
        Usaré estos datos para preparar tu diagnóstico personalizado y enviarte contenido práctico sobre ventas, marketing y crecimiento para negocios similares al tuyo.
      </p>
      <p className="leading-relaxed text-muted-foreground">
        Al continuar, autorizas que comparta tu nombre, correo y WhatsApp con Meta y otras plataformas de medición y publicidad configuradas para medir los resultados de las campañas.
      </p>
      <p className="leading-relaxed text-muted-foreground">
        Si ya no quieres recibir estos contenidos, podrás darte de baja con un solo clic desde cualquiera de los correos que te envíe.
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
  useEffect(() => {
    if (step >= 0 && step < QUESTIONS.length) localStorage.setItem(SAVE_KEY, JSON.stringify({ step, answers }));
    else if (step !== -1) localStorage.removeItem(SAVE_KEY);
  }, [step, answers]);

  useEffect(() => {
    if (step === DISCARD_STEP) pushGtmEvent('lead_disqualified');
  }, [step]);

  const submit = async (final: Answers & Partial<Contact> & Partial<ChatResult> & { comentariosAdicionales?: string }) => {
    if (final.califica !== true) {
      setStep(DISCARD_STEP);
      return;
    }
    setSending(true);
    try {
      const { diagnostico, perfil, ...rest } = final;
      const contactName = String(rest.nombresCompletos ?? '').trim();
      const contactWhatsApp = String(rest.whatsApp ?? '').trim();
      const businessName = String(rest.nombreNegocio ?? '').trim();
      if (!contactName || !contactWhatsApp || !businessName) {
        throw new Error('Confirma tus nombres completos, WhatsApp y nombre del negocio.');
      }
      await saveLeadDetails({ data: {
        sessionId: final.sessionId ?? '',
        token: final.token ?? '',
        nombresCompletos: contactName,
        whatsApp: contactWhatsApp,
        nombreNegocio: businessName,
      } });
      const res = await submitDiagnostico({ data: {
        sessionId: final.sessionId ?? '',
        token: final.token ?? '',
        nombresCompletos: rest.nombresCompletos ?? undefined,
        whatsApp: rest.whatsApp ?? undefined,
        correo: rest.correo ?? undefined,
        ciudad: rest.ciudad ?? undefined,
        nombreNegocio: rest.nombreNegocio ?? undefined,
        comentariosAdicionales: rest.comentariosAdicionales ?? undefined,
        origen: localStorage.getItem(ORIGIN_KEY) ?? undefined,
      } });
      storeGtmUserData(final);
      pushGtmEvent('qualified_lead');
      setRecordId(res.id);
      setStep(BOOKING_STEP);
    } catch {
      toast.error('No pude enviar tus respuestas. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const advanceQuestion = (questionIndex: number, value: string) => {
    const question = QUESTIONS[questionIndex];
    const isWhatsAppNo = question.key === 'vendePorWhatsApp' && value === 'No';
    if (isWhatsAppNo) {
      setStep(DISCARD_STEP);
    } else if (questionIndex < QUESTIONS.length - 1) {
      setStep(questionIndex + 1);
    } else {
      setStep(CHAT_STEP);
    }
  };

  const select = (v: string) => {
    const question = QUESTIONS[step];
    if (!question) return;
    setAnswers((current) => ({ ...current, [question.key]: v }));
    advanceQuestion(step, v);
  };

  const goNext = () => {
    const question = QUESTIONS[step];
    if (!question) return;
    advanceQuestion(step, answers[question.key] ?? '');
  };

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
            {step === -1 && <Intro onStart={() => { pushGtmEvent('form_start'); setStep(0); }} />}
            {inQuestions && <Question index={step} value={answers[QUESTIONS[step].key]} onSelect={select} />}
            {step === DISCARD_STEP && <Discard />}
            {step === CHAT_STEP && (
              <QualifyChat
                initialContext={chatContext}
                formAnswers={answers}
                onDone={(result) => setChat(result)}
                onContinue={() => setStep(CONTACT_STEP)}
                onDiscard={() => setStep(DISCARD_STEP)}
              />
            )}
            {step === RESULT_STEP && chat && <DiagnosisResult items={chat.diagnostico} profile={chat.perfil} onNext={() => setStep(CONTACT_STEP)} />}
            {step === BOOKING_STEP && chat && <Booking recordId={recordId} sessionId={chat.sessionId} token={chat.token} />}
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
              <ContactForm
                initial={contact ?? (chat ? {
                  nombresCompletos: chat.datosContacto.nombresCompletos,
                  whatsApp: chat.datosContacto.whatsApp,
                  nombreNegocio: chat.datosContacto.nombreNegocio,
                } : null)}
                sending={sending}
                onBack={() => setStep(RESULT_STEP)}
                onSubmit={(c) => { setContact(c); setStep(CONSENT_STEP); }}
              />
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
