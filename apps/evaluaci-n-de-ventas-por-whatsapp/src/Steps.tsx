import { useEffect, useMemo, useRef, useState } from 'react';
import { es } from 'date-fns/locale';
import { ArrowRight, ArrowUpRight, Banknote, CalendarCheck, CalendarDays, Check, Clock3, Copy, CreditCard, Loader2, MessageCircle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@project/components/ui/button';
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
      <section className="space-y-4 rounded-2xl border border-primary/20 bg-gradient-to-br from-card via-card to-primary/10 p-5 text-sm sm:p-6">
        <span className="inline-flex w-fit rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background">Pago único · USD 25,00</span>
        <h3 className="text-xl font-semibold">Diagnóstico completo</h3>
        <p className="text-muted-foreground">Sesión de 45 minutos · IVA incluido</p>
        <DiagnosisIncludes />
        <p>El total es USD 25,00, con el 15% de IVA incluido.</p>
        <DepositCreditNotice />
        <p>Primero confirmarás la fecha y hora; luego eliges cómo pagar. La cita queda pre-reservada mientras verificamos el comprobante.</p>
      </section>
      <Button data-btn size="lg" className="w-full sm:w-auto" onClick={onNext}>Continuar para agendar el diagnóstico completo <ArrowRight className="ml-2 h-4 w-4" /></Button>
    </div>
  );
}

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const slotDayKey = (iso: string) => dayKey(new Date(iso));
function DiagnosisIncludes() {
  const items = [
    {
      title: 'Revisión de herramientas y canales',
      description: 'Analizamos las herramientas que usas hoy para atender y dar seguimiento a tus prospectos.',
    },
    {
      title: 'Análisis de tu proceso de venta',
      description: 'Revisamos cómo presentas tu oferta y acompañas al cliente hasta la decisión de compra.',
    },
    {
      title: 'Informe con próximos pasos',
      description: 'Recibirás recomendaciones claras sobre qué conviene mejorar primero.',
    },
  ];

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Incluye</h3>
      <ul className="space-y-4">
        {items.map(({ title, description }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check aria-hidden="true" className="h-4 w-4 stroke-[3]" />
            </span>
            <span className="space-y-1">
              <span className="block font-semibold">{title}</span>
              <span className="block leading-relaxed text-muted-foreground">{description}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DepositCreditNotice() {
  return (
    <p className="text-sm">
      Los USD 25,00 pagados por el diagnóstico se descuentan del precio de un servicio de Ecoss Lead si lo contratas dentro de los 7 días posteriores a recibir el informe. No es un reembolso en efectivo; después de ese plazo, el abono vence.
    </p>
  );
}

function PaymentCardIcons() {
  const cardClass = 'h-7 w-10 shrink-0';
  return (
    <div role="group" aria-label="Tarjetas aceptadas" className="flex items-center gap-1.5">
      <svg role="img" aria-label="Visa" viewBox="0 0 48 32" className={cardClass}>
        <rect x="1" y="1" width="46" height="30" rx="4" fill="white" stroke="#d6d3d1" />
        <path d="M13 9h4l2 7.5L23 9h4l-7.5 14h-3.4L13 9z" fill="#1a1f71" />
      </svg>
      <svg role="img" aria-label="Mastercard" viewBox="0 0 48 32" className={cardClass}>
        <rect x="1" y="1" width="46" height="30" rx="4" fill="white" stroke="#d6d3d1" />
        <circle cx="20" cy="16" r="8" fill="#eb001b" />
        <circle cx="28" cy="16" r="8" fill="#f79e1b" fillOpacity="0.9" />
      </svg>
      <svg role="img" aria-label="Diners Club" viewBox="0 0 48 32" className={cardClass}>
        <rect x="1" y="1" width="46" height="30" rx="4" fill="white" stroke="#d6d3d1" />
        <circle cx="24" cy="16" r="10" fill="#0079be" />
        <path d="M24 7v18M21 9c-2 2-3 4-3 7s1 5 3 7M27 9c2 2 3 4 3 7s-1 5-3 7" fill="none" stroke="white" strokeWidth="1.8" />
      </svg>
      <svg role="img" aria-label="Discover" viewBox="0 0 48 32" className={cardClass}>
        <rect x="1" y="1" width="46" height="30" rx="4" fill="white" stroke="#d6d3d1" />
        <circle cx="24" cy="16" r="9" fill="#f58220" />
        <path d="M15 16h18" stroke="white" strokeWidth="2.5" />
        <circle cx="24" cy="16" r="3" fill="white" />
      </svg>
    </div>
  );
}

const PAYMENT_DETAILS = `Produbanco
Tipo: Cuenta corriente
Número de cuenta: 27059114441
Titular: ECOSSLEAD S.A.S.
RUC: 0195163782001
Correo: ventas@ecosslead.com
Celular: 0979345683`;
const PAYMENT_LINK = 'https://ppls.me/G5IRn2yBXUbWNaxUk5Xw';
const WHATSAPP_NUMBER = '593979345683';

export function Booking({ recordId }: { recordId: string }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [allSlots, setAllSlots] = useState<string[]>([]);
  const [calendarStarted, setCalendarStarted] = useState(false);
  const [day, setDay] = useState<Date>();
  const [selectedSlot, setSelectedSlot] = useState('');
  const [selectionConfirmed, setSelectionConfirmed] = useState(false);
  const [prebooking, setPrebooking] = useState<{ start: string; expiresAt: string; paymentMethod: 'transfer' | 'payphone' } | null>(null);
  const [busy, setBusy] = useState('');
  const [slotError, setSlotError] = useState('');
  const [copied, setCopied] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  const load = () => {
    setSlots(null);
    setAllSlots([]);
    setDay(undefined);
    setSelectedSlot('');
    setSelectionConfirmed(false);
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
  useEffect(() => {
    if (calendarStarted) calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [calendarStarted]);

  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    allSlots.forEach((s) => m.set(slotDayKey(s), [...(m.get(slotDayKey(s)) ?? []), s]));
    return m;
  }, [allSlots]);
  const availableSlots = useMemo(() => new Set(slots ?? []), [slots]);
  const availableDays = useMemo(() => new Set((slots ?? []).map(slotDayKey)), [slots]);

  const choosePayment = async (paymentMethod: 'transfer' | 'payphone') => {
    if (!selectedSlot) return;
    setBusy(paymentMethod);
    try {
      const result = await bookSlot({ data: { recordId, start: selectedSlot, paymentMethod } });
      setPrebooking({ start: selectedSlot, expiresAt: result.expiresAt, paymentMethod });
    }
    catch (e) { toast.error(e instanceof Error ? e.message : 'No se pudo crear la pre-reserva.'); load(); }
    finally { setBusy(''); }
  };

  const copyPaymentDetails = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_DETAILS);
      setCopied(true);
      toast.success('Datos bancarios copiados.');
    } catch (error) {
      toast.error(error instanceof Error ? `No se pudieron copiar los datos: ${error.message}` : 'No se pudieron copiar los datos bancarios.');
    }
  };

  const whatsappMessage = prebooking
    ? `Hola, ya realicé el pago de USD 25,00 para el diagnóstico completo. Mi cita es el ${new Date(prebooking.start).toLocaleString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Elegí ${prebooking.paymentMethod === 'transfer' ? 'transferencia o depósito' : 'PayPhone'}. Adjunto el comprobante para validar la pre-reserva.`
    : '';
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;
  const chosenDate = selectedSlot ? new Date(selectedSlot) : null;
  const summaryDate = (iso: string) => new Date(iso).toLocaleString('es-EC', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  return (
    <div className="space-y-5">
      {(prebooking || calendarStarted) && <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary"><CalendarCheck className="h-5 w-5" /></span>}
      {prebooking ? (
        <>
          <h2 className="text-2xl">Pre-reserva pendiente de pago</h2>
          <p className="text-muted-foreground">Recibiremos tu comprobante por WhatsApp y lo validaremos manualmente. Solo después de confirmarlo crearemos la reunión de Zoom y enviaremos la invitación a tu correo.</p>
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h3 className="font-semibold">Resumen de tu pedido</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Diagnóstico antes de IVA</dt><dd>USD 21,74</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">IVA 15% incluido</dt><dd>USD 3,26</dd></div>
              <div className="flex justify-between gap-4 border-t pt-2 font-semibold"><dt>Total a pagar</dt><dd>USD 25,00</dd></div>
            </dl>
            <div className="space-y-2 text-sm">
              <p className="flex items-start gap-2">
                <CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span><span className="font-medium">Fecha:</span> {new Date(prebooking.start).toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
              </p>
              <p className="flex items-start gap-2">
                <Clock3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span><span className="font-medium">Hora:</span> {new Date(prebooking.start).toLocaleTimeString('es-EC', { hour: 'numeric', minute: '2-digit' })}</span>
              </p>
              <p className="flex items-start gap-2">
                {prebooking.paymentMethod === 'transfer'
                  ? <Banknote aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  : <CreditCard aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                <span><span className="font-medium">Forma de pago:</span> {prebooking.paymentMethod === 'transfer' ? 'Transferencia o depósito' : 'Tarjeta mediante PayPhone'}</span>
              </p>
            </div>
            <p className="text-sm text-muted-foreground">Retenemos el horario hasta {summaryDate(prebooking.expiresAt)} (máximo 8 horas; para citas próximas, hasta 30 minutos antes).</p>
          </section>
          {prebooking.paymentMethod === 'transfer' ? (
            <section className="space-y-3 rounded-xl border bg-card p-4">
              <h3 className="flex items-center gap-2 font-semibold"><Banknote className="h-4 w-4" /> Transferencia o depósito</h3>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs">{PAYMENT_DETAILS}</pre>
              <Button data-btn type="button" variant="outline" className="w-full" onClick={copyPaymentDetails}>
                {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                {copied ? 'Datos copiados' : 'Copiar datos bancarios'}
              </Button>
            </section>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <CreditCard aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                <span className="text-sm text-muted-foreground">Tarjetas aceptadas</span>
                <PaymentCardIcons />
              </div>
              <Button data-btn asChild className="w-full">
                <a href={PAYMENT_LINK} target="_blank" rel="noopener noreferrer"><CreditCard className="mr-2 h-4 w-4" /> Pagar USD 25,00 con PayPhone <ArrowUpRight className="ml-2 h-4 w-4" /></a>
              </Button>
            </>
          )}
          <Button data-btn asChild size="lg" className="w-full">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="mr-2 h-4 w-4" /> Ya pagué: enviar comprobante por WhatsApp
            </a>
          </Button>
        </>
      ) : (
        <>
          <section className="space-y-4 rounded-2xl border border-primary/20 bg-gradient-to-br from-card via-card to-primary/10 p-5 sm:p-6">
            <span className="inline-flex w-fit rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background">Pago único · USD 25,00</span>
            <h3 className="text-xl font-semibold">Diagnóstico completo</h3>
            <DiagnosisIncludes />
            <h4 className="border-t pt-4 font-semibold">Tu abono de USD 25,00</h4>
            <DepositCreditNotice />
            <Button data-btn size="lg" className="w-full" onClick={() => setCalendarStarted(true)}>
              Agendar diagnóstico completo <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </section>
          {calendarStarted && (
            <div ref={calendarRef} className="scroll-mt-6 space-y-5">
              <h2 className="text-2xl">Reserva tu diagnóstico completo</h2>
              <p className="text-muted-foreground">El diagnóstico dura 45 minutos y cuesta USD 25,00, con USD 3,26 de IVA incluido. Hay horarios de lunes a viernes de 09:00 a 13:00 y de 14:00 a 18:00; puedes reservar con al menos 4 horas de anticipación.</p>
              {slots === null ? <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
              : slotError ? (
                <div role="alert" className="space-y-2">
                  <p className="text-sm text-destructive">{slotError}</p>
                  <Button data-btn variant="outline" onClick={load}>Reintentar</Button>
                </div>
              ) : days.size === 0 ? <p className="text-sm text-muted-foreground">No hay horarios disponibles ahora mismo.</p>
              : <>
                {availableDays.size === 0 && <p role="status" className="text-sm text-muted-foreground">No hay fechas con horarios libres. Las fechas tachadas no se pueden agendar.</p>}
                {!day && availableDays.size > 0 && <p role="status" className="text-sm font-medium">Selecciona un día disponible para ver los horarios.</p>}
                <Calendar
                  mode="single"
                  selected={day}
                  onSelect={(nextDay) => { setDay(nextDay); setSelectedSlot(''); setSelectionConfirmed(false); }}
                  disabled={(date) => !availableDays.has(dayKey(date))}
                  fromMonth={new Date(new Date().getFullYear(), new Date().getMonth(), 1)}
                  locale={es}
                  weekStartsOn={0}
                  className="mx-auto w-full max-w-[32rem] p-0 sm:p-3"
                  classNames={{
                    months: 'flex w-full',
                    month: 'w-full space-y-5',
                    head_row: 'flex w-full',
                    head_cell: 'text-muted-foreground flex-1 min-w-0 rounded-md font-normal text-xs sm:text-base',
                    row: 'flex w-full mt-2',
                    cell: 'relative flex-1 min-w-0 p-0 text-center text-sm focus-within:relative focus-within:z-20',
                    day: `${buttonVariants({ variant: 'ghost' })} mx-auto h-10 w-10 p-0 text-base font-medium aria-selected:opacity-100 sm:h-14 sm:w-14 sm:text-lg`,
                    day_selected: '!bg-orange-500 !text-white !rounded-full hover:!bg-orange-500 focus:!bg-orange-500',
                    day_today: '!bg-orange-500 !text-white !opacity-100 !rounded-full hover:!bg-orange-500 focus:!bg-orange-500',
                    day_disabled: 'text-muted-foreground line-through opacity-50',
                  }}
                  aria-label="Calendario para elegir un día"
                />
                {day ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold capitalize">{day.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
                    <div aria-label="Elige una hora" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                      {(days.get(dayKey(day)) ?? []).map((s) => {
                        const available = availableSlots.has(s);
                        return (
                          <Button data-btn key={s} variant={selectedSlot === s ? 'default' : 'outline'} disabled={!available || !!busy} className={!available ? 'line-through' : undefined} onClick={() => { setSelectedSlot(s); setSelectionConfirmed(false); }}>
                            {new Date(s).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                          </Button>
                        );
                      })}
                    </div>
                    {chosenDate && (
                      <section className="space-y-3 rounded-xl border bg-card p-4">
                        <h3 className="font-semibold">Confirma la fecha y el total</h3>
                        <div className="space-y-2 text-sm">
                          <p className="flex items-start gap-2">
                            <CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <span><span className="font-medium">Fecha:</span> {chosenDate.toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
                          </p>
                          <p className="flex items-start gap-2">
                            <Clock3 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <span><span className="font-medium">Hora:</span> {chosenDate.toLocaleTimeString('es-EC', { hour: 'numeric', minute: '2-digit' })}</span>
                          </p>
                        </div>
                        <dl className="space-y-2 text-sm">
                          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Diagnóstico antes de IVA</dt><dd>USD 21,74</dd></div>
                          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">IVA 15% incluido</dt><dd>USD 3,26</dd></div>
                          <div className="flex justify-between gap-4 border-t pt-2 font-semibold"><dt>Total a pagar</dt><dd>USD 25,00</dd></div>
                        </dl>
                        {!selectionConfirmed ? (
                          <Button data-btn className="w-full" onClick={() => setSelectionConfirmed(true)}>Confirmar esta fecha y hora</Button>
                        ) : (
                          <div className="space-y-2">
                            <p className="text-sm font-medium">Elige cómo pagar para crear tu pre-reserva:</p>
                            <Button data-btn variant="outline" className="w-full" disabled={!!busy} onClick={() => choosePayment('transfer')}>
                              {busy === 'transfer' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Banknote className="mr-2 h-4 w-4" />}
                              Transferencia o depósito
                            </Button>
                            <Button data-btn variant="outline" className="w-full" disabled={!!busy} onClick={() => choosePayment('payphone')}>
                              {busy === 'payphone' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CreditCard className="mr-2 h-4 w-4" />}
                              Tarjeta mediante PayPhone
                            </Button>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-muted-foreground">Tarjetas aceptadas</span>
                              <PaymentCardIcons />
                            </div>
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                ) : null}
              </>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export const TIPS = [
  'Guardaría respuestas rápidas para precios, envíos y formas de pago para responder con agilidad.',
  'Mantendría actualizado el catálogo de WhatsApp Business con fotos, precios y stock para que tus clientes puedan decidir sin esperar.',
  'Retomaría la conversación con quienes preguntaron y aún no compraron dentro de 24–48 horas.',
];
