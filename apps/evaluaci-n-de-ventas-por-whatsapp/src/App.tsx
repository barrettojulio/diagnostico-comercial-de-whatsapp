import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCircle2, Loader2, MessageSquarePlus } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Textarea } from '@project/components/ui/textarea';
import { Progress } from '@project/components/ui/progress';
import { Toaster } from '@project/components/ui/sonner';
import { toast } from 'sonner';
import { submitDiagnostico } from 'zitejs/api';
import QualifyChat, { type ChatResult } from './QualifyChat';
import ContactForm, { type Contact } from './ContactForm';
import { QUESTIONS, type FieldKey } from './questions';
import { Booking, DiagnosisResult, TIPS } from './Steps';

type Answers = Partial<Record<FieldKey, string>>;

// Google Tag Manager
const GTM_ID = 'GTM-NVJ2FLNP';
if (typeof window !== 'undefined' && !document.getElementById('gtm-script')) {
  const w = window as unknown as { dataLayer: unknown[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const s = document.createElement('script');
  s.id = 'gtm-script';
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(s);
}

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
        Descubre cuántas ventas estás perdiendo en <span className="em-accent">WhatsApp</span>.
      </h1>
      <p className="max-w-md text-muted-foreground">
        Este diagnóstico está dirigido a tiendas online y negocios que comercializan productos físicos: ropa, calzado,
        tecnología, ferretería, repuestos, cosmética y artículos para el hogar.
      </p>
      <p className="max-w-md text-muted-foreground">Responde unas preguntas rápidas y recibe un diagnóstico personalizado con las oportunidades de mejora de tu negocio.</p>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border">
        <div className="bg-card p-4">
          <p className="text-3xl font-semibold tracking-[-0.04em]">20+</p>
          <p className="mono-label mt-1 text-muted-foreground">Negocios diagnosticados</p>
        </div>
        <div className="bg-card p-4">
          <p className="text-3xl font-semibold tracking-[-0.04em]">2 min</p>
          <p className="mono-label mt-1 text-muted-foreground">Gratis, sin compromiso</p>
        </div>
      </div>
      <Button data-btn size="lg" onClick={onStart} className="w-full sm:w-auto">
        Hacer mi diagnóstico <ArrowUpRight className="ml-1 h-4 w-4" />
      </Button>
    </div>
  );
}

function Question({ index, value, onSelect }: { index: number; value?: string; onSelect: (v: string) => void }) {
  const q = QUESTIONS[index];
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary"><q.icon className="h-5 w-5" /></span>
        <p className="mono-label font-medium text-primary">Pregunta {index + 1} de {TOTAL}{index >= 3 && ' · ya casi terminas'}</p>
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

function Done({ booked }: { booked: string | null }) {
  return (
    <div className="space-y-4 text-center">
      <CheckCircle2 className="mx-auto h-14 w-14 text-primary" />
      <h2 className="text-2xl">{booked ? '¡Tu auditoría está agendada!' : '¡Gracias por completar el diagnóstico!'}</h2>
      <p className="text-muted-foreground">
        {booked
          ? `Te esperamos el ${new Date(booked).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Te llegó una invitación a tu correo con el enlace de la videollamada.`
          : 'Hemos recibido tus respuestas. Pronto te contactaremos para tu auditoría personalizada.'}
      </p>
    </div>
  );
}

function Discard() {
  return (
    <div className="space-y-5 text-center">
      <h2 className="text-2xl">¡Gracias por tu interés!</h2>
      <p className="text-muted-foreground">
        Por el momento, estamos enfocados en negocios que ya utilizan WhatsApp como canal de venta de sus productos y buscan mejorar su proceso comercial.
      </p>
      <div className="space-y-2 rounded-xl border bg-card p-4 text-left">
        <p className="font-semibold">3 consejos para vender más por WhatsApp hoy mismo:</p>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">{TIPS.map((t) => <li key={t}>{t}</li>)}</ol>
      </div>
      <p className="text-muted-foreground">Encuentra más ideas y estrategias en mi canal de YouTube.</p>
      <Button data-btn asChild size="lg">
        <a href="https://www.youtube.com/@barrettojulio" target="_blank" rel="noopener noreferrer">Ver canal de YouTube</a>
      </Button>
    </div>
  );
}

const DISCARD_STEP = QUESTIONS.length + 1;
const CONTACT_STEP = QUESTIONS.length + 2;
const CONSENT_STEP = QUESTIONS.length + 3;
const COMMENT_STEP = QUESTIONS.length + 4;
const TOTAL = QUESTIONS.length + 1;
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

function Comment({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-primary"><MessageSquarePlus className="h-5 w-5" /></span>
        <p className="mono-label font-medium text-primary">Pregunta {TOTAL} de {TOTAL}</p>
      </div>
      <h2 className="text-2xl leading-[1.12]">
        ¿Hay algo más que quieras contarnos sobre tu negocio o tus ventas por WhatsApp?
        <span className="ml-2 text-base font-normal text-muted-foreground">(opcional)</span>
      </h2>
      <Textarea value={value} maxLength={2000} rows={5} className="rounded-[5px] bg-card" placeholder="Escribe aquí tu comentario..." onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
const REDIRECT_URL = 'https://juliobarreto.com/formulario-auditoria';

function Consent({ sending, onBack, onSubmit }: { sending: boolean; onBack: () => void; onSubmit: () => void }) {
  return (
    <div className="space-y-5">
      <p className="leading-relaxed text-muted-foreground">
        Se usarán estos datos para ayudarte con la auditoría personalizada. También te enviaremos contenido práctico sobre ventas, marketing y crecimiento para negocios similares al tuyo.
      </p>
      <p className="leading-relaxed text-muted-foreground">
        Puedes darte de baja en cualquier momento con un solo clic desde cualquier correo que recibas.
      </p>
      <div className="flex items-center justify-between pt-3">
        <Button data-btn variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
        <Button data-btn disabled={sending} onClick={onSubmit}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Quiero mi auditoría gratis</Button>
      </div>
    </div>
  );
}
const isDiscard = (a: Answers) =>
  a.vendePorWhatsApp === 'No' || a.disposicionAInvertir === 'No tengo previsto invertir por el momento.';

export default function App() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } })();
  const resumable = saved && saved.step >= 0 && (saved.step < QUESTIONS.length || saved.step === COMMENT_STEP);
  const [step, setStep] = useState<number>(resumable ? saved.step : -1); // -1 intro, QUESTIONS.length = done
  const [answers, setAnswers] = useState<Answers>(resumable ? saved.answers ?? {} : {});
  const [sending, setSending] = useState(false);
  const [contact, setContact] = useState<Contact | null>(null);
  const [comment, setComment] = useState<string>(resumable ? saved.comment ?? '' : '');
  const [chat, setChat] = useState<ChatResult | null>(null);
  const [recordId, setRecordId] = useState('');
  const [booked, setBooked] = useState<string | null>(null);

  useEffect(() => {
    if (step >= 0 && (step < QUESTIONS.length || step === COMMENT_STEP)) localStorage.setItem(SAVE_KEY, JSON.stringify({ step, answers, comment }));
    else if (step !== -1) localStorage.removeItem(SAVE_KEY);
  }, [step, answers, comment]);

  const submit = async (final: Answers & Partial<Contact> & Partial<ChatResult> & { comentariosAdicionales?: string }) => {
    setSending(true);
    try {
      const { diagnostico, ...rest } = final;
      const res = await submitDiagnostico({
        ...(rest as Required<Answers>),
        diagnosticoPersonalizado: diagnostico?.length ? diagnostico.map((d) => `• ${d}`).join('\n') : undefined,
        origen: localStorage.getItem(ORIGIN_KEY) ?? undefined,
      });
      if (isDiscard(final) || final.califica === false) setStep(DISCARD_STEP);
      else { setRecordId(res.id); setStep(BOOKING_STEP); }
    } catch {
      toast.error('No pudimos enviar tus respuestas. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const select = (v: string) => {
    const next = { ...answers, [QUESTIONS[step].key]: v };
    setAnswers(next);
    if (step < QUESTIONS.length - 1) setTimeout(() => goNext(next), 250);
    else setTimeout(() => (isDiscard(next) ? submit(next) : setStep(COMMENT_STEP)), 250);
  };

  const goNext = (a: Answers) => {
    if (step === 0 && a.vendePorWhatsApp === 'No') submit({ vendePorWhatsApp: 'No' });
    else setStep((s) => s + 1);
  };

  const inQuestions = step >= 0 && step < QUESTIONS.length;
  const isLast = step === QUESTIONS.length - 1;

  return (
    <div className="min-h-screen bg-background">
      <Toaster />
      {(inQuestions || step === COMMENT_STEP) && <Progress value={((inQuestions ? step + 1 : TOTAL) / TOTAL) * 100} className="h-1 rounded-none" />}
      <header className="mx-auto flex max-w-xl items-center px-5 pt-6">
        <a href="https://juliobarreto.com" target="_blank" rel="noopener noreferrer" aria-label="Julio Barreto">
          <img src="https://juliobarreto.com/wp-content/uploads/2026/11/Logotipo-Julio-Barreto-1.png" alt="Julio Barreto" width={352} height={79} className="h-7 w-auto" />
        </a>
      </header>
      <main className="mx-auto flex min-h-[calc(100vh-4.25rem)] max-w-xl flex-col justify-center px-5 py-10">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.25 }}>
            {step === -1 && <Intro onStart={() => setStep(0)} />}
            {inQuestions && <Question index={step} value={answers[QUESTIONS[step].key]} onSelect={select} />}
            {step === QUESTIONS.length && <Done booked={booked} />}
            {step === DISCARD_STEP && <Discard />}
            {step === RESULT_STEP && chat && <DiagnosisResult items={chat.diagnostico} onNext={() => setStep(CONTACT_STEP)} />}
            {step === BOOKING_STEP && <Booking recordId={recordId} fallbackUrl={REDIRECT_URL} onBooked={(iso) => { setBooked(iso); setStep(QUESTIONS.length); }} />}
            {step === CHAT_STEP && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-2xl">Último paso: cuéntanos un poco más</h2>
                  <p className="text-muted-foreground">Unas preguntas rápidas para personalizar tu diagnóstico. Responde con tus palabras.</p>
                </div>
              <QualifyChat onDone={(r) => {
                setChat(r);
                if (r.califica) setStep(r.diagnostico.length ? RESULT_STEP : CONTACT_STEP);
                else submit({ ...answers, ...r, comentariosAdicionales: comment.trim() || undefined });
              }} />
              </div>
            )}
            {step === COMMENT_STEP && <Comment value={comment} onChange={setComment} />}
            {step === CONSENT_STEP && (
              <Consent sending={sending} onBack={() => setStep(CONTACT_STEP)} onSubmit={() => submit({ ...answers, ...contact, ...chat, comentariosAdicionales: comment.trim() || undefined })} />
            )}
            {step === CONTACT_STEP && (
              <ContactForm initial={contact} sending={sending} onBack={() => setStep(COMMENT_STEP)} onSubmit={(c) => { setContact(c); setStep(CONSENT_STEP); }} />
            )}
          </motion.div>
        </AnimatePresence>
        {step === COMMENT_STEP && (
          <div className="mt-8 flex items-center justify-between">
            <Button data-btn variant="ghost" onClick={() => setStep(QUESTIONS.length - 1)}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
            <Button data-btn variant="outline" onClick={() => setStep(CHAT_STEP)}>{comment.trim() ? 'Siguiente' : 'Omitir'} <ArrowRight className="ml-2 h-4 w-4" /></Button>
          </div>
        )}
        {inQuestions && (
          <div className="mt-8 flex items-center justify-between">
            <Button data-btn variant="ghost" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Atrás
            </Button>
            {isLast ? (
              <Button data-btn disabled={!answers[QUESTIONS[step].key] || sending}
                onClick={() => (isDiscard(answers) ? submit(answers) : setStep(COMMENT_STEP))}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {isDiscard(answers) ? 'Enviar' : 'Siguiente'}
              </Button>
            ) : (
              <Button data-btn variant="outline" disabled={!answers[QUESTIONS[step].key]} onClick={() => goNext(answers)}>
                Siguiente <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </main>
      <footer className="mx-auto max-w-xl px-5 pb-8">
        <p className="mono-label text-muted-foreground">© 2026 Julio Barreto · Ecoss Lead</p>
      </footer>
    </div>
  );
}
