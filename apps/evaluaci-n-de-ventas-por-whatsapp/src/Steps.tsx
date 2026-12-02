import { useEffect, useMemo, useState } from 'react';
import { es } from 'date-fns/locale';
import { ArrowRight, CalendarCheck, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Calendar } from '@project/components/ui/calendar';
import { Skeleton } from '@project/components/ui/skeleton';
import { getSlots } from './functions/getSlots.functions';
import { bookSlot } from './functions/bookSlot.functions';
import { SYSTEM_LEVEL_LABELS, SUPPLEMENTAL_SERVICE_LABELS, type QualificationProfile } from './QualifyChat';

export function DiagnosisResult({ items, profile, onNext }: { items: string[]; profile: QualificationProfile; onNext: () => void }) {
  return (
    <div className="space-y-5">
      <span className="eyebrow"><Sparkles className="h-3.5 w-3.5 text-primary" /> Tu diagnóstico inicial</span>
      <h2 className="text-2xl leading-snug">Hallazgos iniciales para vender mejor</h2>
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
      <section className="space-y-2 rounded-xl border bg-accent/30 p-4 text-sm">
        <h3 className="font-semibold">Diagnóstico completo · 45 minutos · USD 20</h3>
        <p>En la sesión analizamos tus herramientas y tu forma de vender. Después recibirás un informe con próximos pasos.</p>
        <p>Si contratas un servicio dentro de los 7 días posteriores a la entrega del informe, los USD 20 se abonan al servicio. Después de ese plazo, el abono vence.</p>
        <p>Puedes agendar ahora y pagar después por transferencia o depósito, o con tarjeta.</p>
      </section>
      <Button data-btn size="lg" className="w-full sm:w-auto" onClick={onNext}>Continuar para agendar el diagnóstico completo <ArrowRight className="ml-2 h-4 w-4" /></Button>
    </div>
  );
}

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const slotDayKey = (iso: string) => dayKey(new Date(iso));

export function Booking({ recordId, fallbackUrl, onBooked }: { recordId: string; fallbackUrl: string; onBooked: (iso: string, joinUrl: string) => void }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [allSlots, setAllSlots] = useState<string[]>([]);
  const [day, setDay] = useState<Date>();
  const [busy, setBusy] = useState('');
  const [slotError, setSlotError] = useState('');

  const load = () => {
    setSlots(null);
    setAllSlots([]);
    setDay(undefined);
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
    allSlots.forEach((s) => m.set(slotDayKey(s), [...(m.get(slotDayKey(s)) ?? []), s]));
    return m;
  }, [allSlots]);
  const availableSlots = useMemo(() => new Set(slots ?? []), [slots]);
  const availableDays = useMemo(() => new Set((slots ?? []).map(slotDayKey)), [slots]);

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
      <p className="text-muted-foreground">Elige primero el día y luego la hora. La reunión dura 45 minutos y dejamos 15 minutos entre citas. Los horarios son de 08:00 a 13:00 y de 14:00 a 18:00, en tu zona horaria.</p>
      {slots === null ? <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
        : slotError ? (
          <div role="alert" className="space-y-2">
            <p className="text-sm text-destructive">{slotError}</p>
            <Button data-btn variant="outline" onClick={load}>Reintentar</Button>
          </div>
        ) : days.size === 0 ? <p className="text-sm text-muted-foreground">No hay horarios disponibles ahora mismo.</p>
        : <>
          {availableDays.size === 0 && <p role="status" className="text-sm text-muted-foreground">No hay fechas con horarios libres. Las fechas tachadas no se pueden agendar.</p>}
          <Calendar
            mode="single"
            selected={day}
            onSelect={setDay}
            disabled={(date) => !availableDays.has(dayKey(date))}
            fromMonth={new Date(new Date().getFullYear(), new Date().getMonth(), 1)}
            locale={es}
            weekStartsOn={1}
            className="mx-auto w-full max-w-full p-0 sm:p-3"
            classNames={{
              months: 'flex w-full',
              month: 'w-full space-y-4',
              head_row: 'flex w-full',
              head_cell: 'text-muted-foreground flex-1 min-w-0 rounded-md font-normal text-xs sm:text-sm',
              row: 'flex w-full mt-2',
              cell: 'relative flex-1 min-w-0 p-0 text-center text-sm focus-within:relative focus-within:z-20 [&:has([aria-selected])]:bg-accent',
              day_disabled: 'text-muted-foreground line-through opacity-50',
            }}
            aria-label="Calendario para elegir un día"
          />
          <p className="text-xs text-muted-foreground">Los fines de semana, las fechas sin cupos y las que están fuera de los próximos 15 días aparecen bloqueadas. Puedes avanzar para consultar otros meses.</p>
          {day ? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold capitalize">{day.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
              <div aria-label="Elige una hora" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {(days.get(dayKey(day)) ?? []).map((s) => {
                const available = availableSlots.has(s);
                return (
                  <Button data-btn key={s} variant="outline" disabled={!available || !!busy} className={!available ? 'line-through' : undefined} onClick={() => book(s)}>
                    {busy === s ? <Loader2 className="h-4 w-4 animate-spin" /> : new Date(s).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                  </Button>
                );
              })}
              </div>
            </div>
          ) : <p role="status" className="text-sm text-muted-foreground">Selecciona un día disponible para ver los horarios.</p>}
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
