import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Clock, Loader2, MessageSquarePlus, ShoppingCart } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Textarea } from '@project/components/ui/textarea';
import { Progress } from '@project/components/ui/progress';
import { Toaster } from '@project/components/ui/sonner';
import { toast } from 'sonner';
import { submitDiagnostico } from 'zitejs/api';
import ContactForm, { type Contact } from './ContactForm';
import { QUESTIONS, type FieldKey } from './questions';

type Answers = Partial<Record<FieldKey, string>>;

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
      <motion.div
        className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/30"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
      >
        <motion.div
          animate={{ x: [0, 3, -2, 0], rotate: [0, -8, 4, 0], y: [0, -2, 0, 0] }}
          transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.2, ease: 'easeInOut' }}
        >
          <ShoppingCart className="h-6 w-6" />
        </motion.div>
      </motion.div>
      <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
        ¿Qué tan bien estás aprovechando WhatsApp para vender?
      </h1>
      <p className="text-muted-foreground">
        Este diagnóstico está dirigido a tiendas online, negocios que comercializan productos físicos como ropa,
        calzado, tecnología, ferretería, repuestos, cosmética y artículos para el hogar.
      </p>
      <p className="text-muted-foreground">Responde estas preguntas para identificar oportunidades de mejora.</p>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Clock className="h-4 w-4" /> Te tomará aproximadamente 2 minutos.
      </div>
      <Button size="lg" onClick={onStart} className="w-full sm:w-auto">
        Comenzar <ArrowRight className="ml-2 h-4 w-4" />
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
        <p className="text-sm font-medium text-primary">Pregunta {index + 1} de {TOTAL}</p>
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

function Done() {
  return (
    <div className="space-y-4 text-center">
      <CheckCircle2 className="mx-auto h-14 w-14 text-primary" />
      <h2 className="text-2xl font-bold">¡Gracias por completar el diagnóstico!</h2>
      <p className="text-muted-foreground">Hemos recibido tus respuestas. Pronto te compartiremos oportunidades de mejora para tus ventas por WhatsApp.</p>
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
      <p className="text-muted-foreground">
        Si quieres encontrar ideas, recomendaciones y estrategias para mejorar las ventas de tu negocio, te invito a visitar mi canal de YouTube.
      </p>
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
        <Button disabled={sending} onClick={onSubmit}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Enviar</Button>
      </div>
    </div>
  );
}
const isDiscard = (a: Answers) =>
  a.vendePorWhatsApp === 'No' || a.disposicionAInvertir === 'No tengo previsto invertir por el momento.';

export default function App() {
  const [step, setStep] = useState(-1); // -1 intro, QUESTIONS.length = done
  const [answers, setAnswers] = useState<Answers>({});
  const [sending, setSending] = useState(false);
  const [contact, setContact] = useState<Contact | null>(null);
  const [comment, setComment] = useState('');

  const submit = async (final: Answers & Partial<Contact> & { comentariosAdicionales?: string }, win?: Window | null) => {
    setSending(true);
    try {
      await submitDiagnostico(final as Required<Answers>);
      if (isDiscard(final)) setStep(DISCARD_STEP);
      else {
        if (win) win.location.href = REDIRECT_URL;
        else window.open(REDIRECT_URL, '_blank', 'noopener');
        setStep(QUESTIONS.length);
      }
    } catch {
      win?.close();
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
            {step === QUESTIONS.length && <Done />}
            {step === DISCARD_STEP && <Discard />}
            {step === COMMENT_STEP && <Comment value={comment} onChange={setComment} />}
            {step === CONSENT_STEP && (
              <Consent sending={sending} onBack={() => setStep(CONTACT_STEP)} onSubmit={() => submit({ ...answers, ...contact, comentariosAdicionales: comment.trim() || undefined }, window.open('', '_blank'))} />
            )}
            {step === CONTACT_STEP && (
              <ContactForm initial={contact} sending={sending} onBack={() => setStep(COMMENT_STEP)} onSubmit={(c) => { setContact(c); setStep(CONSENT_STEP); }} />
            )}
          </motion.div>
        </AnimatePresence>
        {step === COMMENT_STEP && (
          <div className="mt-8 flex items-center justify-between">
            <Button variant="ghost" onClick={() => setStep(QUESTIONS.length - 1)}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
            <Button variant="outline" onClick={() => setStep(CONTACT_STEP)}>{comment.trim() ? 'Siguiente' : 'Omitir'} <ArrowRight className="ml-2 h-4 w-4" /></Button>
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
