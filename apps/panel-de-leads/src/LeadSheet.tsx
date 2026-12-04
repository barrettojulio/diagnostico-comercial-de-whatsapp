import { useEffect, useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@project/components/ui/sheet';
import { Badge } from '@project/components/ui/badge';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { DatePicker } from '@project/components/ui/date-picker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@project/components/ui/alert-dialog';
import { CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Activity from './Activity';
import { STAGES } from './Kanban';
import { fromDateOnly, toDateOnly } from './utils';
import type { ListLeadsOutputType } from './functions/listLeads.functions';
import { getPendingBooking, type GetPendingBookingOutputType } from './functions/getPendingBooking.functions';
import { confirmPayment } from './functions/confirmPayment.functions';

export type Lead = ListLeadsOutputType['leads'][0];

const Row = ({ k, v }: { k: string; v?: string }) => (
  <div className="grid grid-cols-3 gap-2 py-1.5 text-sm"><span className="text-muted-foreground">{k}</span><span className="col-span-2 whitespace-pre-wrap">{v || '—'}</span></div>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-1 border-t pt-4"><h3 className="text-sm font-semibold">{title}</h3>{children}</div>
);

export type LeadPatch = { etapaCrm?: string; proximoSeguimiento?: string | null; valorEstimado?: number | null; nombresCompletos?: string; nombreNegocio?: string };

export default function LeadSheet({ lead, onClose, onUpdate, onDelete, activityKey, onBookingConfirmed }: {
  lead: Lead | null;
  onClose: () => void;
  onUpdate: (l: Lead, p: LeadPatch) => void;
  onDelete: (l: Lead) => Promise<boolean>;
  activityKey: number;
  onBookingConfirmed: () => void;
}) {
  const [pendingBooking, setPendingBooking] = useState<GetPendingBookingOutputType['hold']>(null);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [pendingError, setPendingError] = useState('');
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [confirmedStart, setConfirmedStart] = useState<string | null>(null);
  const [bookingSynchronized, setBookingSynchronized] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!lead) return;
    let active = true;
    setPendingBooking(null);
    setPendingError('');
    setConfirmedStart(null);
    setBookingSynchronized(false);
    setPendingLoading(true);
    getPendingBooking({ data: { leadId: lead.id } })
      .then((result) => {
        if (!active) return;
        setPendingBooking(result.hold);
        setConfirmedStart(result.appointmentStart);
        setBookingSynchronized(true);
        if (result.synchronized) onBookingConfirmed();
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : 'No pude consultar la pre-reserva.';
        if (active) setPendingError(message);
      })
      .finally(() => { if (active) setPendingLoading(false); });
    return () => { active = false; };
  }, [lead?.id]);

  const confirm = async () => {
    if (!lead) return;
    setConfirmingPayment(true);
    try {
      const result = await confirmPayment({ data: { leadId: lead.id } });
      setConfirmedStart(result.start);
      setBookingSynchronized(true);
      setPendingBooking(null);
      toast.success('Confirmé el pago y envié la invitación de Zoom al correo del lead.');
      onBookingConfirmed();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No pude confirmar el pago.');
    } finally {
      setConfirmingPayment(false);
    }
  };

  const appointmentForDisplay = bookingSynchronized
    ? confirmedStart
    : confirmedStart ?? (lead?.citaAgendada ? new Date(lead.citaAgendada).toISOString() : null);

  return (
    <Sheet open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {lead && <>
          <SheetHeader>
            <SheetTitle>{lead.nombresCompletos || 'Sin nombre'}</SheetTitle>
            <div className="flex flex-wrap gap-2">
              {lead.etapaDeCompra != null && <Badge>Etapa {lead.etapaDeCompra}/5</Badge>}
            </div>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1"><p className="text-xs text-muted-foreground">Etapa</p>
                <Select value={lead.etapaCrm} onValueChange={(v) => onUpdate(lead, { etapaCrm: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-1"><p className="text-xs text-muted-foreground">Próximo seguimiento</p>
                <DatePicker value={fromDateOnly(lead.proximoSeguimiento)} onChange={(d) => onUpdate(lead, { proximoSeguimiento: toDateOnly(d) })} /></div>
              <div className="space-y-1"><p className="text-xs text-muted-foreground">Monto del negocio (USD)</p>
                <Input key={lead.id} type="number" min={0} defaultValue={lead.valorEstimado ?? ''}
                  onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== (lead.valorEstimado ?? null)) onUpdate(lead, { valorEstimado: v }); }} />
                <p className="text-[11px] text-muted-foreground">Registraremos una estimación; al marcar Ganado confirmarás el monto real.</p></div>
            </div>
            <Section title="Datos del cliente">
              <div className="space-y-1.5">
                <label htmlFor="lead-full-name" className="text-xs font-medium text-muted-foreground">Nombre del cliente</label>
                <Input id="lead-full-name" key={`${lead.id}-name-${lead.nombresCompletos ?? ''}`} defaultValue={lead.nombresCompletos ?? ''} maxLength={150}
                  onBlur={(e) => { const value = e.target.value.trim(); if (value.length >= 3 && value !== (lead.nombresCompletos ?? '')) onUpdate(lead, { nombresCompletos: value }); }} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="lead-business-name" className="text-xs font-medium text-muted-foreground">Nombre del negocio</label>
                <Input id="lead-business-name" key={`${lead.id}-business-${lead.nombreNegocio ?? ''}`} defaultValue={lead.nombreNegocio ?? ''} maxLength={150}
                  onBlur={(e) => { const value = e.target.value.trim(); if (value.length >= 2 && value !== (lead.nombreNegocio ?? '')) onUpdate(lead, { nombreNegocio: value }); }} />
              </div>
              <p className="text-[11px] text-muted-foreground">Los cambios se guardan al salir de cada campo.</p>
            </Section>
            <Section title="Pago y pre-reserva">
              {pendingLoading ? <p className="text-sm text-muted-foreground">Estoy consultando el estado del pago…</p>
                : pendingError ? <p role="alert" className="text-sm text-destructive">{pendingError}</p>
                : pendingBooking ? (
                  <div className="space-y-3 rounded-lg border p-3">
                    <Badge variant="secondary">Pendiente de pago</Badge>
                    <Row k="Fecha" v={new Date(pendingBooking.start).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })} />
                    <Row k="Método" v={pendingBooking.paymentMethod === 'transfer' ? 'Transferencia o depósito' : 'PayPhone'} />
                    <Row k="Total por validar" v="USD 25,00 (IVA incluido)" />
                    <Row k="Vence" v={new Date(pendingBooking.expiresAt).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })} />
                    <p className="text-xs text-muted-foreground">Antes de confirmar, verifica que el pago se haya recibido. Al confirmarlo, crearé la reunión de Zoom y enviaré la invitación.</p>
                    <Button data-btn className="w-full" disabled={confirmingPayment} onClick={confirm}>
                      {confirmingPayment && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Confirmar pago recibido y enviar invitación
                    </Button>
                  </div>
                ) : appointmentForDisplay ? (
                  <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-primary" />Cita confirmada: {new Date(appointmentForDisplay).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                ) : <p className="text-sm text-muted-foreground">No hay una pre-reserva pendiente de pago.</p>}
            </Section>
            <Section title="Notas y actividad"><Activity leadId={lead.id} refreshKey={activityKey} /></Section>
            <Section title="Contacto">
              <Row k="WhatsApp" v={lead.whatsApp} /><Row k="Correo" v={lead.correo} /><Row k="Ciudad" v={lead.ciudad} /><Row k="Origen" v={lead.origen} />
              <Row k="Cita" v={appointmentForDisplay ? new Date(appointmentForDisplay).toLocaleString('es') : undefined} />
              {lead.whatsApp && <a className="text-sm font-medium text-primary underline" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${lead.whatsApp.replace(/\D/g, '')}`}>Escribir por WhatsApp</a>}
            </Section>
            <Section title="Resumen y perfil de calificación"><p className="whitespace-pre-wrap text-sm">{lead.resumenDelLead || '—'}</p></Section>
            <Section title="Diagnóstico mostrado al lead"><p className="whitespace-pre-wrap text-sm">{lead.diagnosticoPersonalizado || '—'}</p></Section>
            <Section title="Respuestas">
              <Row k="Vende por WhatsApp" v={lead.vendePorWhatsApp} /><Row k="Tipo" v={lead.tipoDeWhatsApp} /><Row k="Productos" v={lead.comoMuestraProductos} />
              <Row k="Gestión" v={lead.gestionDeConversaciones} /><Row k="Publicidad" v={lead.inversionEnPublicidad} /><Row k="Disposición" v={lead.disposicionAInvertir} />
              <Row k="Comentarios" v={lead.comentariosAdicionales} />
            </Section>
            <Section title="Conversación"><p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs leading-relaxed">{lead.conversacionDelChat || '—'}</p></Section>
            <div className="border-t pt-4">
              <AlertDialog open={deleteOpen} onOpenChange={(open) => { if (!deleting) setDeleteOpen(open); }}>
                <AlertDialogTrigger asChild>
                  <Button data-btn type="button" variant="destructive" className="w-full">
                    <Trash2 className="mr-2 h-4 w-4" /> Eliminar lead
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>¿Eliminar este lead?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Al eliminar a {lead.nombresCompletos || lead.correo || 'este lead'} del CRM, cancelaré sus pre-reservas y citas de Google Calendar, además de sus reuniones de Zoom asociadas. No puedo revertir un evento Purchase que ya envié a Stape.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel data-btn disabled={deleting}>Cancelar</AlertDialogCancel>
                    <Button data-btn type="button" variant="destructive" disabled={deleting} onClick={async () => {
                      setDeleting(true);
                      try {
                        const deleted = await onDelete(lead);
                        if (deleted) setDeleteOpen(false);
                      } finally {
                        setDeleting(false);
                      }
                    }}>
                      {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Eliminar lead
                    </Button>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}
