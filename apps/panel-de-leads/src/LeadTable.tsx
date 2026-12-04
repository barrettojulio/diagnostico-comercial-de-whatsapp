import { useEffect, useState } from 'react';
import { Badge } from '@project/components/ui/badge';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import type { Lead } from './LeadSheet';
import { STAGES } from './Kanban';
import { fmtMoney } from './utils';

const PAGE = 25;
const inPipeline = (l: Lead) => !!l.califica || (l.califica == null && !!(l.correo || l.whatsApp));

export default function LeadTable({ leads, rows: all, onOpen }: { leads: Lead[] | null; rows: Lead[]; onOpen: (l: Lead) => void }) {
  const [etapa, setEtapa] = useState('all');
  const [page, setPage] = useState(0);
  const filtered = all.filter((l) => etapa === 'all' || (etapa === 'nocalifica' ? !inPipeline(l) : inPipeline(l) && l.etapaCrm === etapa));
  useEffect(() => setPage(0), [etapa, all.length]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="space-y-3">
      <Select value={etapa} onValueChange={setEtapa}><SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">Todas las etapas</SelectItem>{STAGES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}<SelectItem value="nocalifica">No califican</SelectItem></SelectContent></Select>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Nombre</TableHead><TableHead>Compra</TableHead><TableHead>Etapa CRM</TableHead><TableHead>Estado comercial</TableHead><TableHead>Valor</TableHead><TableHead>Origen</TableHead><TableHead>Cita</TableHead></TableRow></TableHeader>
          <TableBody>
            {!leads ? Array.from({ length: 5 }).map((_, i) => <TableRow key={i}><TableCell colSpan={8}><Skeleton className="h-6" /></TableCell></TableRow>)
              : rows.length === 0 ? <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">No hay leads con estos filtros.</TableCell></TableRow>
              : rows.map((l) => (
                <TableRow key={l.id} className="cursor-pointer" onClick={() => onOpen(l)}>
                  <TableCell className="whitespace-nowrap text-sm">{l.fecha ? new Date(l.fecha).toLocaleDateString('es') : '—'}</TableCell>
                  <TableCell><p className="font-medium">{l.nombresCompletos || '—'}</p><p className="text-xs text-muted-foreground">{l.correo}</p></TableCell>
                  <TableCell>{l.etapaDeCompra != null ? <Badge variant={l.etapaDeCompra >= 4 ? 'default' : 'secondary'}>{l.etapaDeCompra}/5</Badge> : '—'}</TableCell>
                  <TableCell className="text-sm">{inPipeline(l) ? l.etapaCrm : 'No califica'}</TableCell>
                  <TableCell className="text-sm">{l.estadoComercial === 'proceso_confirmado' ? 'Proceso confirmado' : l.estadoComercial === 'calificado' ? 'Calificado' : l.estadoComercial === 'descartado' ? 'Descartado' : 'Pendiente'}</TableCell>
                  <TableCell className="text-sm">{l.valorEstimado != null ? fmtMoney(l.valorEstimado) : '—'}</TableCell>
                  <TableCell className="text-sm">{l.origen || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{l.citaAgendada ? new Date(l.citaAgendada).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-end gap-2 text-sm">
        <span className="text-muted-foreground">Página {page + 1} de {pages}</span>
        <Button data-btn variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
        <Button data-btn variant="outline" size="sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Siguiente</Button>
      </div>
    </div>
  );
}
