import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@project/components/ui/sheet';
import { Badge } from '@project/components/ui/badge';
import { Checkbox } from '@project/components/ui/checkbox';
import type { ListLeadsOutputType } from 'zitejs/api';

export type Lead = ListLeadsOutputType['leads'][0];

const Row = ({ k, v }: { k: string; v?: string }) => (
  <div className="grid grid-cols-3 gap-2 py-1.5 text-sm"><span className="text-muted-foreground">{k}</span><span className="col-span-2 whitespace-pre-wrap">{v || '—'}</span></div>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-1 border-t pt-4"><h3 className="text-sm font-semibold">{title}</h3>{children}</div>
);

export default function LeadSheet({ lead, onClose, onToggle }: { lead: Lead | null; onClose: () => void; onToggle: (l: Lead, v: boolean) => void }) {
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
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox checked={!!lead.contactado} onCheckedChange={(v) => onToggle(lead, !!v)} /> Contactado
            </label>
            <Section title="Contacto">
              <Row k="WhatsApp" v={lead.whatsApp} /><Row k="Correo" v={lead.correo} /><Row k="Ciudad" v={lead.ciudad} /><Row k="Origen" v={lead.origen} />
              <Row k="Cita" v={lead.citaAgendada ? new Date(lead.citaAgendada).toLocaleString('es') : undefined} />
              {lead.whatsApp && <a className="text-sm font-medium text-primary underline" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${lead.whatsApp.replace(/\D/g, '')}`}>Escribir por WhatsApp</a>}
            </Section>
            <Section title="Resumen (Claude)"><p className="whitespace-pre-wrap text-sm">{lead.resumenDelLead || '—'}</p></Section>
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
