import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { es } from 'date-fns/locale';
import { ArrowRight, ArrowUpRight, Banknote, CalendarDays, Check, Clock3, Copy, CreditCard, Loader2, MessageCircle, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@project/components/ui/button';
import { Calendar } from '@project/components/ui/calendar';
import { Skeleton } from '@project/components/ui/skeleton';
import { getSlots } from './functions/getSlots.functions';
import { bookSlot } from './functions/bookSlot.functions';
import { SYSTEM_LEVEL_LABELS, SUPPLEMENTAL_SERVICE_LABELS, type QualificationProfile } from './QualifyChat';

export function DiagnosisResult({ items, profile, recomendaciones, onNext }: { items: string[]; profile: QualificationProfile; recomendaciones: { servicio: string; prioridad: number; problema: string; evidencia: string; objetivo: string }[]; onNext: () => void }) {
  return (
    <div className="space-y-5">
      <span className="eyebrow"><Sparkles className="h-3.5 w-3.5 text-primary" /> Tu diagnóstico inicial</span>
      <h2 className="text-2xl leading-snug">Este es tu diagnóstico comercial inicial</h2>
      <ul className="space-y-3">
        {items.map((t, i) => (
          <li key={i} className="flex gap-3 rounded-xl border bg-card p-4 text-sm leading-relaxed">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>{t}
          </li>
        ))}
      </ul>
      <section className="space-y-3">
        <h3 className="font-semibold">Soluciones que conviene evaluar</h3>
        {recomendaciones.length > 0 ? [...recomendaciones].sort((a, b) => a.prioridad - b.prioridad).map((rec, index) => {
          const labels: Record<string, string> = {
            whatsapp_business: 'Optimización de WhatsApp Business',
            crm_whatsapp: 'Implementación de CRM',
            tienda_online: 'Tienda online',
            publicidad_medicion: 'Publicidad y medición',
            asesoria_conversion: 'Optimización de conversión',
            automatizacion: 'Automatización de seguimiento',
            capacitacion: 'Capacitación comercial',
          };
          return (
            <article key={rec.servicio + index} className="rounded-xl border bg-card p-4 text-sm">
              <p className="font-semibold">{index + 1}. {labels[rec.servicio] ?? rec.servicio}</p>
              <p className="mt-1">{rec.problema}</p>
              <p className="mt-1 text-muted-foreground"><strong>Evidencia:</strong> {rec.evidencia}</p>
              <p className="mt-1 text-muted-foreground"><strong>Objetivo:</strong> {rec.objetivo}</p>
            </article>
          );
        }) : <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">Con la información disponible todavía no hay evidencia suficiente para recomendar un servicio específico.</p>}
      </section>
      <div className="space-y-2 rounded-xl border bg-card p-4 text-sm">
        <p><span className="font-semibold">Lo que identifico:</span> {profile.nivelesActuales.map((level) => SYSTEM_LEVEL_LABELS[level]).join(', ') || 'Aún no identificado'}</p>
        <p><span className="font-semibold">Lo que te recomiendo:</span> {profile.nivelRecomendado ? SYSTEM_LEVEL_LABELS[profile.nivelRecomendado] : 'No aplica para tu caso'}</p>
        {(profile.serviciosComplementarios ?? []).length > 0 && (
          <p><span className="font-semibold">También conviene evaluar:</span> {(profile.serviciosComplementarios ?? []).map((service) => SUPPLEMENTAL_SERVICE_LABELS[service]).join(', ')} durante la asesoría.</p>
        )}
      </div>
      <section className="space-y-4 rounded-2xl border border-primary/20 bg-gradient-to-br from-card via-card to-primary/10 p-5 text-sm sm:p-6">
        <h3 className="text-xl font-semibold">Asesoría + Diagnóstico Comercial</h3>
        <p className="text-3xl font-semibold tracking-tight">USD 25</p>
        <p className="text-muted-foreground">IVA incluido · Sesión de 45 minutos por Zoom, realizada por un asesor de Ecoss Lead.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Sesión de 45 minutos.</li>
          <li>Revisión del proceso de ventas.</li>
          <li>Identificación de problemas y oportunidades.</li>
          <li>Informe de hallazgos.</li>
          <li>Grabación de la sesión.</li>
        </ul>
        <DepositCreditNotice />
        <p>Si decides avanzar, podrás elegir una fecha, hora y forma de pago para solicitar una pre-reserva. Un asesor de Ecoss Lead realizará la sesión.</p>
      </section>
      <Button data-btn size="lg" className="w-full sm:w-auto" onClick={onNext}>Continuar para contratar la asesoría <ArrowRight className="ml-2 h-4 w-4" /></Button>
    </div>
  );
}

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const slotDayKey = (iso: string) => dayKey(new Date(iso));
function DiagnosisIncludes() {
  const items = [
    {
      title: 'Revisión del proceso y los canales',
      description: 'Un asesor de Ecoss Lead revisará las herramientas que utiliza tu negocio para atender y dar seguimiento a sus prospectos.',
    },
    {
      title: 'Análisis del proceso de venta',
      description: 'Se analizará cómo presentas tus productos y acompañas al cliente hasta la decisión de compra.',
    },
    {
      title: 'Informe de hallazgos',
      description: 'Recibirás recomendaciones claras sobre qué conviene mejorar primero.',
    },
    {
      title: 'Grabación de la sesión',
      description: 'La grabación estará disponible para que puedas volver a consultar la asesoría.',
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
      Si contratas un servicio de Ecoss Lead dentro de los 7 días posteriores a recibir el informe, los USD 25,00 podrán aplicarse como abono. No es un reembolso en efectivo. Después de ese plazo, el abono vence.
    </p>
  );
}

function PaymentCardIcons() {
  return (
    <span role="group" aria-label="Tarjetas aceptadas" className="flex shrink-0 items-center gap-1">
      <svg role="img" aria-label="Visa" viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6">
        <path fill="#1A1F71" d="M9.112 8.262L5.97 15.758H3.92L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.3a.904.904 0 01.894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.66 3.66 0 011.913.336l.34-1.59a5.207 5.207 0 00-1.814-.333c-1.917 0-3.266 1.02-3.278 2.479-.012 1.079.963 1.68 1.698 2.04.756.367 1.01.603 1.006.931-.005.504-.602.725-1.16.734-.975.015-1.54-.263-1.992-.473l-.351 1.642c.453.208 1.289.39 2.156.398 2.037 0 3.37-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 00-.826.55l-2.909 6.946h2.036l.405-1.12h2.488zm-2.163-2.656l1.02-2.815.588 2.815zm-8.16-4.84l-1.603 7.496H8.34l1.605-7.496z" />
      </svg>
      <svg role="img" aria-label="Mastercard" viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6">
        <path fill="#EB001B" d="M11.343 18.031c.058.049.12.098.181.146-1.177.783-2.59 1.238-4.107 1.238C3.32 19.416 0 16.096 0 12c0-4.095 3.32-7.416 7.416-7.416 1.518 0 2.931.456 4.105 1.238-.06.051-.12.098-.165.15C9.6 7.489 8.595 9.688 8.595 12c0 2.311 1.001 4.51 2.748 6.031z" />
        <path fill="#F79E1B" d="M16.584 4.584c-1.52 0-2.931.456-4.105 1.238.06.051.12.098.165.15C14.4 7.489 15.405 9.688 15.405 12c0 2.31-1.001 4.507-2.748 6.031-.058.049-.12.098-.181.146 1.177.783 2.588 1.238 4.107 1.238C20.68 19.416 24 16.096 24 12c0-4.094-3.32-7.416-7.416-7.416z" />
        <path fill="#FF5F00" d="M12 6.174c-.096.075-.189.15-.28.231C10.156 7.764 9.169 9.765 9.169 12c0 2.236.987 4.236 2.551 5.595.09.08.185.158.28.232.096-.074.189-.152.28-.232 1.563-1.359 2.551-3.359 2.551-5.595 0-2.235-.987-4.236-2.551-5.595-.09-.08-.184-.156-.28-.231z" />
      </svg>
      <svg role="img" aria-label="Diners Club" viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6">
        <path fill="#0079BE" d="M16.506 11.982a6.026 6.026 0 0 0-3.866-5.618V17.6a6.025 6.025 0 0 0 3.866-5.618zM8.33 17.598V6.365a6.03 6.03 0 0 0-3.863 5.617 6.028 6.028 0 0 0 3.863 5.616zm2.156-15.113A9.497 9.497 0 0 0 .99 11.982a9.495 9.495 0 0 0 9.495 9.494c5.245 0 9.495-4.25 9.496-9.494a9.499 9.499 0 0 0-9.496-9.497Zm-.023 19.888C4.723 22.4 0 17.75 0 12.09 0 5.905 4.723 1.626 10.463 1.627h2.69C18.822 1.627 24 5.903 24 12.09c0 5.658-5.176 10.283-10.848 10.283" />
      </svg>
      <svg role="img" aria-label="Discover" viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6">
        <path fill="#FF6000" d="M14.58 12a2.023 2.023 0 1 1-2.025-2.023h.002c1.118 0 2.023.906 2.023 2.023zm-5.2-2.001c-1.124 0-2.025.884-2.025 1.99 0 1.118.878 1.984 2.007 1.984.319 0 .593-.063.93-.221v-.873c-.296.297-.559.416-.895.416-.747 0-1.277-.542-1.277-1.312 0-.73.547-1.306 1.243-1.306.354 0 .622.126.93.428v-.873a1.898 1.898 0 0 0-.913-.233zm-3.352 1.545c-.445-.165-.576-.273-.576-.479 0-.239.233-.422.553-.422.222 0 .405.091.598.308l.388-.508a1.665 1.665 0 0 0-1.117-.422c-.673 0-1.186.467-1.186 1.089 0 .524.239.792.936 1.043.291.103.438.171.513.217a.456.456 0 0 1 .222.394c0 .308-.245.536-.576.536-.354 0-.639-.177-.809-.507l-.479.461c.342.502.752.724 1.317.724.771 0 1.311-.513 1.311-1.249-.002-.603-.252-.876-1.095-1.185zM24 10.3a.29.29 0 0 1-.288.291.29.29 0 0 1-.291-.291v-.003A.29.29 0 1 1 24 10.3zm-.059.001a.235.235 0 0 0-.231-.239.234.234 0 0 0-.232.239c0 .132.104.239.232.239a.235.235 0 0 0 .231-.239zM3.472 13.887h.742v-3.803h-.742v3.803zm12.702-1.248l-1.014-2.554h-.81l1.614 3.9h.399l1.643-3.9h-.804l-1.028 2.554zm2.166 1.248h2.104v-.644h-1.362v-1.027h1.312v-.644h-1.312v-.844h1.362v-.644H18.34v3.803zm5.409-3.557l.11.138h-.097l-.094-.13v.13h-.08v-.334h.107c.081 0 .126.036.126.103.001.046-.025.08-.072.093zm-.006-.092c0-.029-.021-.043-.06-.043h-.014v.087h.014c.039 0 .06-.014.06-.044zm-1.228 2.047l1.197 1.602H22.8l-1.027-1.528h-.097v1.528h-.741v-3.803h1.1c.855 0 1.346.411 1.346 1.123 0 .583-.308.965-.866 1.078zm.103-1.038c0-.37-.251-.563-.713-.563h-.228v1.152h.217c.473-.001.724-.207.724-.589zm-19.487.742a1.91 1.91 0 0 1-.69 1.46c-.365.303-.781.439-1.357.439H.001v-3.803H1.09c1.202 0 2.041.781 2.041 1.904zm-.764-.006c0-.364-.154-.718-.411-.947-.245-.222-.536-.308-1.015-.308H.742v2.515h.199c.479 0 .782-.092 1.015-.302.256-.228.411-.593.411-.958z" />
      </svg>
    </span>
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

export function Booking({ recordId, sessionId, token }: { recordId: string; sessionId: string; token: string }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [allSlots, setAllSlots] = useState<string[]>([]);
  const [calendarStarted, setCalendarStarted] = useState(false);
  const [day, setDay] = useState<Date>();
  const [selectedSlot, setSelectedSlot] = useState('');
  const [selectionConfirmed, setSelectionConfirmed] = useState(false);
  const [prebooking, setPrebooking] = useState<{ start: string; expiresAt: string; paymentMethod: 'transfer' | 'payphone' } | null>(null);
  const [reservationNotice, setReservationNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [slotError, setSlotError] = useState('');
  const [copied, setCopied] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  const load = useCallback((): Promise<string[] | null> => {
    setSlots(null);
    setAllSlots([]);
    setDay(undefined);
    setSelectedSlot('');
    setSelectionConfirmed(false);
    setSlotError('');
    return getSlots({ data: {} }).then((r) => {
      setSlots(r.slots);
      setAllSlots(r.allSlots);
      return r.slots;
    }).catch((error) => {
      setSlots([]);
      setAllSlots([]);
      setSlotError(error instanceof Error ? error.message : 'No pude cargar los horarios.');
      return null;
    });
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (calendarStarted) calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [calendarStarted, reservationNotice]);
  useEffect(() => {
    if (!prebooking) return;
    const expiresAt = Date.parse(prebooking.expiresAt);
    const delay = Math.max(0, expiresAt - Date.now());
    const timer = window.setTimeout(() => {
      setPrebooking(null);
      void load().then((availableSlots) => {
        const slotIsAvailable = availableSlots?.includes(prebooking.start);
        setReservationNotice(availableSlots === null
          ? 'El plazo de la pre-reserva terminó. No pude actualizar la agenda; pulsa Reintentar para revisar si el horario quedó libre.'
          : slotIsAvailable
            ? 'La pre-reserva venció. Liberé el horario y ya aparece disponible para seleccionarlo.'
            : 'La pre-reserva venció y actualicé la agenda; ese horario ya no está disponible.');
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [prebooking, load]);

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
      const result = await bookSlot({ data: { sessionId, token, recordId, start: selectedSlot, paymentMethod } });
      setPrebooking({ start: selectedSlot, expiresAt: result.expiresAt, paymentMethod });
      setReservationNotice('');
    }
    catch (e) { toast.error(e instanceof Error ? e.message : 'No pude crear la pre-reserva.'); void load(); }
    finally { setBusy(''); }
  };

  const copyPaymentDetails = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_DETAILS);
      setCopied(true);
      toast.success('Copié los datos bancarios.');
    } catch (error) {
      toast.error(error instanceof Error ? `No pude copiar los datos: ${error.message}` : 'No pude copiar los datos bancarios.');
    }
  };

  const whatsappMessage = prebooking
    ? `Hola, ya realicé el pago de USD 25,00 para el Asesoría + Diagnóstico Comercial. Mi cita es el ${new Date(prebooking.start).toLocaleString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Elegí ${prebooking.paymentMethod === 'transfer' ? 'transferencia o depósito' : 'PayPhone'}. Adjunto el comprobante para validar la pre-reserva.`
    : '';
  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(whatsappMessage)}`;
  const chosenDate = selectedSlot ? new Date(selectedSlot) : null;
  const summaryDate = (iso: string) => new Date(iso).toLocaleString('es-EC', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });

  return (
    <div className="space-y-5">
      {prebooking ? (
        <>
          <h2 className="text-2xl">Pre-reserva pendiente de pago</h2>
          <p className="text-muted-foreground">El equipo de Ecoss Lead revisará tu comprobante. Una vez confirmado el pago, se confirmará la sesión por Zoom y recibirás la invitación en tu correo.</p>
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
            <p className="text-sm text-muted-foreground">Ecoss Lead mantendrá el horario pre-reservado hasta {summaryDate(prebooking.expiresAt)}. El plazo máximo es de 4 horas laborables; se pausa durante el almuerzo, fuera del horario de atención y los fines de semana. Si no confirmo el pago antes de ese momento, Ecoss Lead liberará automáticamente la pre-reserva.</p>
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
                <a href={PAYMENT_LINK} target="_blank" rel="noopener noreferrer">Pagar USD 25,00 con PayPhone <ArrowUpRight className="ml-2 h-4 w-4" /></a>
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
          {reservationNotice && <p role="status" className="rounded-xl border border-primary/20 bg-accent p-3 text-sm">{reservationNotice}</p>}
          <section className="space-y-4 rounded-2xl border border-primary/20 bg-gradient-to-br from-card via-card to-primary/10 p-5 sm:p-6">
            <span className="inline-flex w-fit rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background">Pago único · USD 25,00</span>
            <h3 className="text-xl font-semibold">Asesoría + Diagnóstico Comercial</h3>
            <p className="text-3xl font-semibold tracking-tight">$25</p>
            <p className="text-sm text-muted-foreground">IVA incluido</p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Sesión de 45 minutos.</li>
              <li>Revisión del proceso de ventas.</li>
              <li>Identificación de problemas y oportunidades.</li>
              <li>Informe de hallazgos.</li>
              <li>Grabación de la sesión.</li>
            </ul>
            <p className="text-sm text-muted-foreground">La sesión será realizada por un asesor de Ecoss Lead.</p>
            <DepositCreditNotice />
            <Button data-btn size="lg" className="w-full" onClick={() => setCalendarStarted(true)}>
              Elegir fecha y hora <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </section>
          {calendarStarted && (
            <div ref={calendarRef} className="w-full min-w-0 scroll-mt-6 space-y-5">
              <h2 className="text-2xl">Elige la fecha de tu asesoría</h2>
              <p className="text-muted-foreground">Un asesor de Ecoss Lead revisará contigo las oportunidades de mejora de tu proceso comercial.</p>
              {slots === null ? <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
              : slotError ? (
                <div role="alert" className="space-y-2">
                  <p className="text-sm text-destructive">{slotError}</p>
                  <Button data-btn variant="outline" onClick={load}>Reintentar</Button>
                </div>
              )               : days.size === 0 ? <p className="text-sm text-muted-foreground">No encuentro horarios disponibles en este momento.</p>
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
                  className="mx-auto w-full min-w-0 max-w-full p-0 sm:max-w-[36rem] sm:p-3"
                  classNames={{
                    months: 'flex w-full',
                    month: 'w-full space-y-5',
                    head_row: 'flex w-full',
                    head_cell: 'text-muted-foreground flex-1 min-w-0 rounded-md font-normal text-xs sm:text-base',
                    row: 'flex w-full mt-2',
                    cell: 'relative flex-1 min-w-0 p-0 text-center text-sm focus-within:relative focus-within:z-20',
                    day: `${buttonVariants({ variant: 'ghost' })} mx-auto h-8 w-8 !rounded-full p-0 text-sm font-medium aria-selected:opacity-100 hover:!rounded-full focus-visible:!rounded-full sm:h-9 sm:w-9 sm:text-base`,
                    day_selected: '!bg-primary !text-primary-foreground !rounded-full hover:!bg-primary focus:!bg-primary',
                    day_today: '!bg-primary !text-primary-foreground !opacity-100 !rounded-full hover:!bg-primary focus:!bg-primary',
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
  'Prepararía respuestas rápidas para precios, envíos y formas de pago para responder con agilidad.',
  'Mantendría actualizado el catálogo de WhatsApp Business con fotos, precios y stock para que tus clientes puedan decidir sin esperar.',
  'Retomaría la conversación con quienes preguntaron y aún no compraron dentro de 24–48 horas.',
];
