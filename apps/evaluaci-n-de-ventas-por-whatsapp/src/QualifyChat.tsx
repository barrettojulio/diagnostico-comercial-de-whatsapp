import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot } from 'lucide-react';

export type ChatResult = { etapaDeCompra: number; califica: boolean; conversacionDelChat: string };

type Step = { q: string; options: string[] };
const STEPS: Step[] = [
  {
    q: '¡Hola! Antes de terminar quiero conocerte un poco mejor 🙂 ¿Sientes que estás perdiendo ventas o clientes por cómo manejas WhatsApp hoy?',
    options: ['No, todo funciona bien', 'Creo que sí, pero no lo he analizado', 'Sí, es un problema claro'],
  },
  {
    q: '¿Has buscado alguna solución para mejorar tus ventas por WhatsApp?',
    options: ['No, aún no', 'Estoy investigando opciones', 'Ya comparé algunas alternativas'],
  },
  {
    q: '¿Cuándo te gustaría resolverlo?',
    options: ['Sin prisa, más adelante', 'En los próximos 3 meses', 'Lo antes posible'],
  },
];

// Etapas: 1 sin problema · 2 consciente del problema · 3 buscando solución · 4 evaluando opciones · 5 listo para decidir
function evaluate(a: number[]): number {
  if (a[0] === 0) return 1;
  let stage = a[1] === 0 ? 2 : a[1] === 1 ? 3 : 4;
  if (a[0] === 2 && stage === 2 && a[2] === 2) stage = 3;
  if (stage >= 3 && a[2] === 2) stage = Math.min(5, stage + 1);
  if (a[2] === 0 && stage > 3) stage = 3;
  return stage;
}

type Msg = { from: 'bot' | 'user'; text: string };

export default function QualifyChat({ onDone }: { onDone: (r: ChatResult) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [typing, setTyping] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const idx = answers.length;

  useEffect(() => {
    setTyping(true);
    const t = setTimeout(() => {
      setTyping(false);
      if (idx < STEPS.length) setMsgs((m) => [...m, { from: 'bot', text: STEPS[idx].q }]);
      else {
        const stage = evaluate(answers);
        const ok = stage >= 3;
        const closing = ok ? '¡Perfecto! Creo que podemos ayudarte. Vamos con tus datos de contacto 👇' : '¡Gracias por tus respuestas!';
        const all = [...msgs, { from: 'bot' as const, text: closing }];
        setMsgs(all);
        setTimeout(() => onDone({
          etapaDeCompra: stage,
          califica: ok,
          conversacionDelChat: all.map((m) => `${m.from === 'bot' ? 'Asistente' : 'Cliente'}: ${m.text}`).join('\n'),
        }), 1400);
      }
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, typing]);

  const reply = (i: number) => {
    setMsgs((m) => [...m, { from: 'user', text: STEPS[idx].options[i] }]);
    setAnswers((a) => [...a, i]);
  };

  const waiting = !typing && idx < STEPS.length && msgs[msgs.length - 1]?.from === 'bot';

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b bg-primary px-4 py-3 text-primary-foreground">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/20"><Bot className="h-5 w-5" /></span>
        <div>
          <p className="font-semibold leading-tight">Asistente de diagnóstico</p>
          <p className="text-xs opacity-80">{typing ? 'escribiendo…' : 'en línea'}</p>
        </div>
      </div>
      <div className="flex max-h-[420px] min-h-[300px] flex-col gap-2 overflow-y-auto bg-background/60 p-4">
        <AnimatePresence initial={false}>
          {msgs.map((m, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.from === 'bot' ? 'self-start rounded-tl-sm bg-card text-foreground shadow-sm' : 'self-end rounded-tr-sm bg-primary text-primary-foreground'}`}>
              {m.text}
            </motion.div>
          ))}
        </AnimatePresence>
        {typing && (
          <div className="flex gap-1 self-start rounded-2xl rounded-tl-sm bg-card px-3.5 py-3 shadow-sm">
            {[0, 1, 2].map((d) => (
              <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-muted-foreground"
                animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.15 }} />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>
      {waiting && (
        <div className="flex flex-col gap-2 border-t p-3">
          {STEPS[idx].options.map((o, i) => (
            <button key={o} onClick={() => reply(i)}
              className="rounded-xl border-2 border-border bg-card px-4 py-2.5 text-left text-sm font-medium transition-colors hover:border-primary hover:bg-accent">
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
