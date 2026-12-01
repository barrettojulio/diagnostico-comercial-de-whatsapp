import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarCheck, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { getSlots, bookSlot } from 'zitejs/api';

export function DiagnosisResult({ items, onNext }: { items: string[]; onNext: () => void }) {
  return (
    <div className="space-y-5">
      <span className="inline-flex items-center gap-2 rounded-full bg-accent px-3 py-1 text-sm font-medium text-primary"><Sparkles className="h-4 w-4" /> Tu diagnóstico</span>
      <h2 className="text-2xl font-bold leading-snug">Detectamos {items.length || 'algunos'} puntos donde podrías estar perdiendo ventas</h2>
      <ul className="space-y-3">
        {items.map((t, i) => (
          <li key={i} className="flex gap-3 rounded-xl border bg-card p-4 text-sm leading-relaxed">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>{t}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">En una auditoría gratuita te mostramos cómo resolverlos paso a paso en tu negocio.</p>
      <Button size="lg" className="w-full sm:w-auto" onClick={onNext}>Quiero mi auditoría gratis <ArrowRight className="ml-2 h-4 w-4" /></Button>
    </div>
  );
}

const dayKey = (iso: string) => new Date(iso).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' });

export function Booking({ recordId, fallbackUrl, onBooked }: { recordId: string; fallbackUrl: string; onBooked: (iso: string) => void }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState('');

  const load = () => getSlots({}).then((r) => setSlots(r.slots)).catch(() => setSlots([]));
  useEffect(() => { load(); }, []);

  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    (slots ?? []).forEach((s) => m.set(dayKey(s), [...(m.get(dayKey(s)) ?? []), s]));
    return m;
  }, [slots]);
  const current = day || [...days.keys()][0];

  const book = async (s: string) => {
    setBusy(s);
    try { await bookSlot({ recordId, start: s }); onBooked(s); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo agendar.'); load(); }
    finally { setBusy(''); }
  };

  return (
    <div className="space-y-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary"><CalendarCheck className="h-5 w-5" /></span>
      <h2 className="text-2xl font-bold">Agenda tu auditoría gratuita</h2>
      <p className="text-muted-foreground">Elige el horario que mejor te quede (30 min, por videollamada). Horas en tu zona horaria.</p>
      {slots === null ? <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        : days.size === 0 ? <p className="text-sm text-muted-foreground">No hay horarios disponibles ahora mismo.</p>
        : <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[...days.keys()].map((d) => (
              <button key={d} onClick={() => setDay(d)} className={`shrink-0 rounded-full border-2 px-3 py-1.5 text-sm capitalize transition-colors ${d === current ? 'border-primary bg-accent font-semibold' : 'border-border'}`}>{d}</button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {(days.get(current) ?? []).map((s) => (
              <Button key={s} variant="outline" disabled={!!busy} onClick={() => book(s)}>
                {busy === s ? <Loader2 className="h-4 w-4 animate-spin" /> : new Date(s).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
              </Button>
            ))}
          </div>
        </>}
      <a href={fallbackUrl} target="_blank" rel="noopener noreferrer" className="block text-sm text-muted-foreground underline underline-offset-4">Prefiero completar el formulario de auditoría</a>
    </div>
  );
}

export const TIPS = [
  'Ten respuestas rápidas guardadas para precio, envíos y formas de pago: responder en menos de 5 minutos multiplica tus cierres.',
  'Usa el catálogo de WhatsApp Business con fotos, precios y stock actualizados para que el cliente decida sin esperar.',
  'Vuelve a escribir a quien preguntó y no compró en 24–48 horas: muchas ventas se pierden solo por no hacer seguimiento.',
];
