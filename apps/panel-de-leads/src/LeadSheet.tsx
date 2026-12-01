import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@project/components/ui/sheet';
import { Badge } from '@project/components/ui/badge';
import { Input } from '@project/components/ui/input';
import { DatePicker } from '@project/components/ui/date-picker';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import Activity from './Activity';
import { STAGES } from './Kanban';
import { fromDateOnly, toDateOnly } from './utils';
import type { ListLeadsOutputType } from './functions/listLeads.functions';

export type Lead = ListLeadsOutputType['leads'][0];

const Row = ({ k, v }: { k: string; v?: string }) => (
  <div className="grid grid-cols-3 gap-2 py-1.5 text-sm"><span className="text-muted-foreground">{k}</span><span className="col-span-2 whitespace-pre-wrap">{v || '—'}</span></div>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-1 border-t pt-4"><h3 className="text-sm font-semibold">{title}</h3>{children}</div>
);

export type LeadPatch = { etapaCrm?: string; proximoSeguimiento?: string | null; valorEstimado?: number | null };

export default function LeadSheet({ lead, onClose, onUpdate, activityKey }: { lead: Lead | null; onClose: () => void; onUpdate: (l: Lead, p: LeadPatch) => void; activityKey: number }) {
  return (
    <Sheet open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {lead && <>
          <SheetHeader>
            <SheetTitle>{lead.nombresCompletos || 'Sin nombre'}</SheetTitle>
            <div className="flex flex-wrap gap-2">
              {lead.etapaDeCompra != null && <Badge>Etapa {lead.etapaDeCompra}/5</Badge>}
              <Badge variant={lead.califica ? 'default' : 'secondary'}>{lead.califica ? 'Califica' : 'No califica'}</Badge>
            </div>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1"><p className="text-xs text-muted-foreground">Etapa</p>
                <Select value={lead.etapaCrm} onValueChange={(v) => onUpdate(lead, { etapaCrm: v })}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
              <div className="space-y-1"><p className="text-xs text-muted-foreground">Próximo seguimiento</p>
                <DatePicker value={fromDateOnly(lead.proximoSeguimiento)} onChange={(d) => onUpdate(lead, { proximoSeguimiento: toDateOnly(d) })} /></div>
              <div className="space-y-1"><p className="text-xs text-muted-foreground">Valor estimado (USD)</p>
                <Input key={lead.id} type="number" min={0} defaultValue={lead.valorEstimado ?? ''}
                  onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== (lead.valorEstimado ?? null)) onUpdate(lead, { valorEstimado: v }); }} />
                <p className="text-[11px] text-muted-foreground">Ingresa el monto cerrado antes de marcar Ganado.</p></div>
            </div>
            <Section title="Notas y actividad"><Activity leadId={lead.id} refreshKey={activityKey} /></Section>
            <Section title="Contacto">
              <Row k="WhatsApp" v={lead.whatsApp} /><Row k="Correo" v={lead.correo} /><Row k="Ciudad" v={lead.ciudad} /><Row k="Origen" v={lead.origen} />
              <Row k="Cita" v={lead.citaAgendada ? new Date(lead.citaAgendada).toLocaleString('es') : undefined} />
              {lead.whatsApp && <a className="text-sm font-medium text-primary underline" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${lead.whatsApp.replace(/\D/g, '')}`}>Escribir por WhatsApp</a>}
            </Section>
            <Section title="Resumen y perfil de calificación (IA)"><p className="whitespace-pre-wrap text-sm">{lead.resumenDelLead || '—'}</p></Section>
            <Section title="Diagnóstico mostrado al lead"><p className="whitespace-pre-wrap text-sm">{lead.diagnosticoPersonalizado || '—'}</p></Section>
            <Section title="Respuestas">
              <Row k="Vende por WhatsApp" v={lead.vendePorWhatsApp} /><Row k="Tipo" v={lead.tipoDeWhatsApp} /><Row k="Productos" v={lead.comoMuestraProductos} />
              <Row k="Gestión" v={lead.gestionDeConversaciones} /><Row k="Publicidad" v={lead.inversionEnPublicidad} /><Row k="Disposición" v={lead.disposicionAInvertir} />
              <Row k="Comentarios" v={lead.comentariosAdicionales} />
            </Section>
            <Section title="Conversación"><p className="whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs leading-relaxed">{lead.conversacionDelChat || '—'}</p></Section>
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}
