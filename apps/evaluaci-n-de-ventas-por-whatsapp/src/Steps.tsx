import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarCheck, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { getSlots } from './functions/getSlots.functions';
import { bookSlot } from './functions/bookSlot.functions';
import { SYSTEM_LEVEL_LABELS, SUPPLEMENTAL_SERVICE_LABELS, type QualificationProfile } from './QualifyChat';

export function DiagnosisResult({ items, profile, onNext }: { items: string[]; profile: QualificationProfile; onNext: () => void }) {
  return (
    <div className="space-y-5">
      <span className="eyebrow"><Sparkles className="h-3.5 w-3.5 text-primary" /> Tu diagnóstico</span>
      <h2 className="text-2xl leading-snug">Tu diagnóstico: oportunidades para vender mejor y reducir pérdidas</h2>
      <ul className="space-y-3">
        {items.map((t, i) => (
          <li key={i} className="flex gap-3 rounded-xl border bg-card p-4 text-sm leading-relaxed">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>{t}
          </li>
        ))}
      </ul>
      <div className="space-y-2 rounded-xl border bg-card p-4 text-sm">
        <p><span className="font-semibold">Lo que ya tienes:</span> {profile.nivelesActuales.map((level) => SYSTEM_LEVEL_LABELS[level]).join(', ') || 'Aún no identificado'}</p>
        <p><span className="font-semibold">Siguiente paso recomendado:</span> {profile.nivelRecomendado ? SYSTEM_LEVEL_LABELS[profile.nivelRecomendado] : 'No aplica para tu caso'}</p>
        {profile.serviciosComplementarios.length > 0 && (
          <p><span className="font-semibold">También podrías revisar:</span> {profile.serviciosComplementarios.map((service) => SUPPLEMENTAL_SERVICE_LABELS[service]).join(', ')}. Lo revisaremos durante la reunión.</p>
        )}
      </div>
      <p className="text-muted-foreground">En la reunión revisaremos tu sistema y tu proceso de ventas. Con esa información prepararemos una propuesta adecuada, basada en tus datos y sin inventar cifras.</p>
      <Button data-btn size="lg" className="w-full sm:w-auto" onClick={onNext}>Agendar reunión de diagnóstico <ArrowRight className="ml-2 h-4 w-4" /></Button>
    </div>
  );
}

const dayKey = (iso: string) => new Date(iso).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'short' });

export function Booking({ recordId, fallbackUrl, onBooked }: { recordId: string; fallbackUrl: string; onBooked: (iso: string, joinUrl: string) => void }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [allSlots, setAllSlots] = useState<string[]>([]);
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState('');
  const [slotError, setSlotError] = useState('');

  const load = () => {
    setSlots(null);
    setAllSlots([]);
    setDay('');
    setSlotError('');
    return getSlots({ data: {} }).then((r) => {
      setSlots(r.slots);
      setAllSlots(r.allSlots);
    }).catch((error) => {
      setSlots([]);
      setAllSlots([]);
      setSlotError(error instanceof Error ? error.message : 'No se pudieron cargar los horarios.');
    });
  };
  useEffect(() => { load(); }, []);

  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    allSlots.forEach((s) => m.set(dayKey(s), [...(m.get(dayKey(s)) ?? []), s]));
    return m;
  }, [allSlots]);
  const availableDays = useMemo(() => new Set((slots ?? []).map(dayKey)), [slots]);

  const book = async (s: string) => {
    setBusy(s);
    try {
      const result = await bookSlot({ data: { recordId, start: s } });
      onBooked(s, result.joinUrl);
    }
    catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo agendar.'); load(); }
    finally { setBusy(''); }
  };

  return (
    <div className="space-y-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary"><CalendarCheck className="h-5 w-5" /></span>
      <h2 className="text-2xl">Agenda una reunión de diagnóstico</h2>
      <p className="text-muted-foreground">Elige el horario que mejor te quede. En esta reunión de 30 minutos por Zoom, revisaremos tu sistema y proceso de ventas para preparar una propuesta adecuada. Horas en tu zona horaria.</p>
      {slots === null ? <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        : slotError ? (
          <div role="alert" className="space-y-2">
            <p className="text-sm text-destructive">{slotError}</p>
            <Button data-btn variant="outline" onClick={load}>Reintentar</Button>
          </div>
        ) : days.size === 0 ? <p className="text-sm text-muted-foreground">No hay horarios disponibles ahora mismo.</p>
        : <>
          {availableDays.size === 0 && <p role="status" className="text-sm text-muted-foreground">No hay fechas con horarios libres. Las fechas tachadas no se pueden agendar.</p>}
          <div aria-label="Elige un día" className="flex gap-2 overflow-x-auto pb-1">
            {[...days.keys()].map((d) => {
              const available = availableDays.has(d);
              return (
                <button
                  type="button"
                  key={d}
                  disabled={!available || !!busy}
                  aria-pressed={day === d}
                  aria-label={available ? d : `${d}, no disponible`}
                  onClick={() => setDay(d)}
                  className={`shrink-0 rounded-full border-2 px-3 py-1.5 text-sm capitalize transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${!available ? 'line-through' : day === d ? 'border-primary bg-accent font-semibold ring-1 ring-primary' : 'border-border'}`}
                >
                  {d}
                </button>
              );
            })}
          </div>
          {day ? (
            <div aria-label="Elige una hora" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {(days.get(day) ?? []).map((s) => {
                const available = (slots ?? []).includes(s);
                return (
                  <Button data-btn key={s} variant="outline" disabled={!available || !!busy} className={!available ? 'line-through' : undefined} onClick={() => book(s)}>
                    {busy === s ? <Loader2 className="h-4 w-4 animate-spin" /> : new Date(s).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                  </Button>
                );
              })}
            </div>
          ) : <p role="status" className="text-sm text-muted-foreground">Primero selecciona un día disponible para ver sus horarios. Las opciones tachadas no se pueden agendar.</p>}
        </>}
      <a href={fallbackUrl} target="_blank" rel="noopener noreferrer" className="block text-sm text-muted-foreground underline underline-offset-4">Prefiero completar el formulario para el diagnóstico</a>
    </div>
  );
}

export const TIPS = [
  'Guardaría respuestas rápidas para precios, envíos y formas de pago para responder con agilidad.',
  'Mantendría actualizado el catálogo de WhatsApp Business con fotos, precios y stock para que tus clientes puedan decidir sin esperar.',
  'Retomaría la conversación con quienes preguntaron y aún no compraron dentro de 24–48 horas.',
];
