import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bot, Send } from 'lucide-react';
import { toast } from 'sonner';
import { qualifyChat } from 'zitejs/api';

export type ChatResult = { etapaDeCompra: number; califica: boolean; conversacionDelChat: string; diagnostico: string[]; resumenDelLead?: string };

type Msg = { role: 'user' | 'assistant'; content: string };

export default function QualifyChat({ onDone }: { onDone: (r: ChatResult) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [typing, setTyping] = useState(true);
  const [finished, setFinished] = useState(false);
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const ask = async (history: Msg[]) => {
    setTyping(true);
    try {
      const r = await qualifyChat({ messages: history });
      const all: Msg[] = [...history, { role: 'assistant', content: r.reply }];
      setMsgs(all);
      if (r.done) {
        setFinished(true);
        const etapa = r.etapa ?? 1;
        setTimeout(() => onDone({
          etapaDeCompra: etapa,
          califica: etapa >= 3,
          conversacionDelChat: all.map((m) => `${m.role === 'assistant' ? 'Asistente' : 'Cliente'}: ${m.content}`).join('\n'),
          diagnostico: r.diagnostico ?? [],
          resumenDelLead: r.resumen,
        }), 1800);
      }
    } catch {
      toast.error('No se pudo obtener respuesta. Intenta de nuevo.');
      setMsgs(history.length ? history.slice(0, -1) : history);
      if (history.length) setText(history[history.length - 1].content);
    } finally {
      setTyping(false);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    ask([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, typing]);

  const send = () => {
    const t = text.trim();
    if (!t || typing || finished) return;
    const next: Msg[] = [...msgs, { role: 'user', content: t.slice(0, 1000) }];
    setMsgs(next);
    setText('');
    ask(next);
  };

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
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${m.role === 'assistant' ? 'self-start rounded-tl-sm bg-card text-foreground shadow-sm' : 'self-end rounded-tr-sm bg-primary text-primary-foreground'}`}>
              {m.content}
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
      {!finished && (
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2 border-t p-3">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000}
            placeholder="Escribe tu respuesta…" disabled={typing}
            className="flex-1 rounded-full border-2 border-border bg-background px-4 py-2.5 text-sm outline-none focus:border-primary disabled:opacity-60" />
          <button type="submit" disabled={typing || !text.trim()} aria-label="Enviar"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40">
            <Send className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
}
