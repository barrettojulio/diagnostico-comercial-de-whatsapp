import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { Toaster } from '@project/components/ui/sonner';
import { Input } from '@project/components/ui/input';
import { Badge } from '@project/components/ui/badge';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { listLeads, setContactado } from 'zitejs/api';
import LeadSheet, { type Lead } from './LeadSheet';

const PAGE = 25;

export default function App() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [q, setQ] = useState('');
  const [etapa, setEtapa] = useState('all');
  const [estado, setEstado] = useState('all');
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<Lead | null>(null);

  useEffect(() => { listLeads({ offset: 0 }).then((r) => setLeads(r.leads)).catch(() => { setLeads([]); toast.error('No se pudieron cargar los leads'); }); }, []);

  const filtered = useMemo(() => (leads ?? []).filter((l) => {
    const t = `${l.nombresCompletos ?? ''} ${l.correo ?? ''} ${l.whatsApp ?? ''} ${l.ciudad ?? ''} ${l.origen ?? ''}`.toLowerCase();
    return t.includes(q.toLowerCase())
      && (etapa === 'all' || String(l.etapaDeCompra ?? '') === etapa)
      && (estado === 'all' || (estado === 'pendiente' ? l.califica && !l.contactado : estado === 'contactado' ? l.contactado : !l.califica));
  }), [leads, q, etapa, estado]);
  useEffect(() => setPage(0), [q, etapa, estado]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, page * PAGE + PAGE);

  const toggle = async (l: Lead, v: boolean) => {
    const apply = (val: boolean) => { setLeads((ls) => ls?.map((x) => (x.id === l.id ? { ...x, contactado: val } : x)) ?? null); setSel((s) => (s?.id === l.id ? { ...s, contactado: val } : s)); };
    apply(v);
    try { await setContactado({ id: l.id, contactado: v }); } catch { apply(!v); toast.error('No se pudo guardar'); }
  };

  const stats = useMemo(() => { const ls = leads ?? []; return [
    ['Total', ls.length], ['Califican', ls.filter((l) => l.califica).length],
    ['Calientes (4–5)', ls.filter((l) => (l.etapaDeCompra ?? 0) >= 4).length], ['Por contactar', ls.filter((l) => l.califica && !l.contactado).length],
  ] as const; }, [leads]);

  return (
    <div className="min-h-screen bg-background">
      <Toaster />
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <h1 className="text-2xl font-bold">Panel de Leads</h1>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map(([k, v]) => <div key={k} className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{k}</p><p className="text-2xl font-bold">{leads ? v : '–'}</p></div>)}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Buscar nombre, correo, ciudad, origen…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select value={etapa} onValueChange={setEtapa}><SelectTrigger className="sm:w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todas las etapas</SelectItem>{[5, 4, 3, 2, 1].map((n) => <SelectItem key={n} value={String(n)}>Etapa {n}</SelectItem>)}</SelectContent></Select>
          <Select value={estado} onValueChange={setEstado}><SelectTrigger className="sm:w-44"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Todos</SelectItem><SelectItem value="pendiente">Por contactar</SelectItem><SelectItem value="contactado">Contactados</SelectItem><SelectItem value="descartado">No califican</SelectItem></SelectContent></Select>
        </div>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Nombre</TableHead><TableHead>Etapa</TableHead><TableHead>Origen</TableHead><TableHead>Cita</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader>
            <TableBody>
              {!leads ? Array.from({ length: 5 }).map((_, i) => <TableRow key={i}><TableCell colSpan={6}><Skeleton className="h-6" /></TableCell></TableRow>)
                : rows.length === 0 ? <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Sin leads</TableCell></TableRow>
                : rows.map((l) => (
                  <TableRow key={l.id} className="cursor-pointer" onClick={() => setSel(l)}>
                    <TableCell className="whitespace-nowrap text-sm">{l.fecha ? new Date(l.fecha).toLocaleDateString('es') : '—'}</TableCell>
                    <TableCell><p className="font-medium">{l.nombresCompletos || '—'}</p><p className="text-xs text-muted-foreground">{l.correo}</p></TableCell>
                    <TableCell>{l.etapaDeCompra != null ? <Badge variant={l.etapaDeCompra >= 4 ? 'default' : 'secondary'}>{l.etapaDeCompra}/5</Badge> : '—'}</TableCell>
                    <TableCell className="text-sm">{l.origen || '—'}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{l.citaAgendada ? new Date(l.citaAgendada).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</TableCell>
                    <TableCell className="text-sm">{!l.califica ? 'No califica' : l.contactado ? '✅ Contactado' : 'Por contactar'}</TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-end gap-2 text-sm">
          <span className="text-muted-foreground">Página {page + 1} de {pages}</span>
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
          <Button variant="outline" size="sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Siguiente</Button>
        </div>
      </div>
      <LeadSheet lead={sel} onClose={() => setSel(null)} onToggle={toggle} />
    </div>
  );
}
