import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock, Loader2, MessageSquarePlus } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Textarea } from '@project/components/ui/textarea';
import { Progress } from '@project/components/ui/progress';
import { Toaster } from '@project/components/ui/sonner';
import { toast } from 'sonner';
import { submitDiagnostico } from 'zitejs/api';
import AnimatedCart from './AnimatedCart';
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
    <div className="space-y-6">
      <AnimatedCart />
      <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
        Descubre cuántas ventas estás perdiendo en WhatsApp
      </h1>
      <p className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-medium text-primary">⭐ +20 negocios ya hicieron su diagnóstico</p>
      <p className="text-muted-foreground">
        Este diagnóstico está dirigido a tiendas online, negocios que comercializan productos físicos como ropa,
        calzado, tecnología, ferretería, repuestos, cosmética y artículos para el hogar.
      </p>
      <p className="text-muted-foreground">Responde unas preguntas rápidas y recibe un diagnóstico personalizado con las oportunidades de mejora de tu negocio.</p>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Clock className="h-4 w-4" /> Solo 2 minutos · Gratis
      </div>
      <Button size="lg" onClick={onStart} className="w-full sm:w-auto">
        Hacer mi diagnóstico <ArrowRight className="ml-2 h-4 w-4" />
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
        <p className="text-sm font-medium text-primary">Pregunta {index + 1} de {TOTAL}{index >= 3 && ' · ¡ya casi terminas!'}</p>
      </div>
      <h2 className="text-2xl font-semibold leading-snug">{q.title}<span className="ml-1 text-primary">*</span></h2>
      <div className="space-y-3" role="radiogroup">
        {q.options.map((opt, i) => {
          const selected = value === opt;
          return (
            <button
              key={opt}
              role="radio"
              aria-checked={selected}
              onClick={() => onSelect(opt)}
              className={`flex w-full items-center gap-3 rounded-xl border-2 bg-card px-4 py-3.5 text-left transition-all hover:border-primary/60 ${
                selected ? 'border-primary bg-accent' : 'border-border'
              }`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-semibold ${
                selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground'
              }`}>
                {selected ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + i)}
              </span>
              <span className="font-medium">{opt}</span>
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
      <h2 className="text-2xl font-bold">{booked ? '¡Tu auditoría está agendada!' : '¡Gracias por completar el diagnóstico!'}</h2>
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
      <h2 className="text-2xl font-bold">¡Gracias por tu interés!</h2>
      <p className="text-muted-foreground">
        Por el momento, estamos enfocados en negocios que ya utilizan WhatsApp como canal de venta de sus productos y buscan mejorar su proceso comercial.
      </p>
      <div className="space-y-2 rounded-xl border bg-card p-4 text-left">
        <p className="font-semibold">3 consejos para vender más por WhatsApp hoy mismo:</p>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">{TIPS.map((t) => <li key={t}>{t}</li>)}</ol>
      </div>
      <p className="text-muted-foreground">Encuentra más ideas y estrategias en mi canal de YouTube.</p>
      <Button asChild size="lg">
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
        <p className="text-sm font-medium text-primary">Pregunta {TOTAL} de {TOTAL}</p>
      </div>
      <h2 className="text-2xl font-semibold leading-snug">
        ¿Hay algo más que quieras contarnos sobre tu negocio o tus ventas por WhatsApp?
        <span className="ml-2 text-base font-normal text-muted-foreground">(opcional)</span>
      </h2>
      <Textarea value={value} maxLength={2000} rows={5} className="bg-card" placeholder="Escribe aquí tu comentario..." onChange={(e) => onChange(e.target.value)} />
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
        <Button variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
        <Button disabled={sending} onClick={onSubmit}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Quiero mi auditoría gratis</Button>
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
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-5 py-12">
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
                  <h2 className="text-2xl font-bold">Último paso: cuéntanos un poco más</h2>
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
            <Button variant="ghost" onClick={() => setStep(QUESTIONS.length - 1)}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
            <Button variant="outline" onClick={() => setStep(CHAT_STEP)}>{comment.trim() ? 'Siguiente' : 'Omitir'} <ArrowRight className="ml-2 h-4 w-4" /></Button>
          </div>
        )}
        {inQuestions && (
          <div className="mt-8 flex items-center justify-between">
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Atrás
            </Button>
            {isLast ? (
              <Button disabled={!answers[QUESTIONS[step].key] || sending}
                onClick={() => (isDiscard(answers) ? submit(answers) : setStep(COMMENT_STEP))}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {isDiscard(answers) ? 'Enviar' : 'Siguiente'}
              </Button>
            ) : (
              <Button variant="outline" disabled={!answers[QUESTIONS[step].key]} onClick={() => goNext(answers)}>
                Siguiente <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
