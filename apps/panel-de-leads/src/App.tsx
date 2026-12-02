import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BellRing, Loader2, RefreshCw, Search } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { toast } from 'sonner';
import { Input } from '@project/components/ui/input';
import { Skeleton } from '@project/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { listLeads } from './functions/listLeads.functions';
import { updateLead } from './functions/updateLead.functions';
import { deleteLead } from './functions/deleteLead.functions';
import LeadSheet, { type Lead, type LeadPatch } from './LeadSheet';
import Kanban from './Kanban';
import LeadTable from './LeadTable';
import { fmtMoney, isDue } from './utils';

// En el embudo: leads que califican o que dejaron datos de contacto
const inPipeline = (l: Lead) => !!l.califica || (l.califica == null && !!(l.correo || l.whatsApp));

export default function App() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState<string | null>(null);
  const [activityKey, setActivityKey] = useState(0);
  const [wonLead, setWonLead] = useState<Lead | null>(null);
  const [saleAmount, setSaleAmount] = useState('');
  const [savingWon, setSavingWon] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const load = (manual = false) => {
    if (manual) setRefreshing(true);
    return listLeads({ data: { offset: 0 } }).then((r) => setLeads(r.leads))
      .catch(() => { setLeads((l) => l ?? []); if (manual) toast.error('No pudimos cargar los leads.'); })
      .finally(() => setRefreshing(false));
  };
  useEffect(() => {
    load(true);
    const id = setInterval(() => document.visibilityState === 'visible' && load(), 30000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(id); window.removeEventListener('focus', onFocus); };
  }, []);

  const search = useMemo(() => (leads ?? []).filter((l) =>
    `${l.nombresCompletos ?? ''} ${l.correo ?? ''} ${l.whatsApp ?? ''} ${l.ciudad ?? ''} ${l.origen ?? ''}`.toLowerCase().includes(q.toLowerCase())), [leads, q]);
  const pipeline = search.filter(inPipeline);
  const due = (leads ?? []).filter((l) => inPipeline(l) && isDue(l.proximoSeguimiento) && l.etapaCrm !== 'Ganado' && l.etapaCrm !== 'Perdido');
  const sel = leads?.find((l) => l.id === selId) ?? null;

  const persistUpdate = async (l: Lead, patch: LeadPatch) => {
    if (patch.etapaCrm === 'Ganado' && (typeof patch.valorEstimado !== 'number' || !Number.isFinite(patch.valorEstimado) || patch.valorEstimado <= 0)) {
      toast.error('Necesitamos un monto real de venta mayor a cero.');
      return false;
    }
    const prev = l;
    const next = { ...l, ...patch, proximoSeguimiento: patch.proximoSeguimiento === null ? undefined : patch.proximoSeguimiento ?? l.proximoSeguimiento, valorEstimado: patch.valorEstimado === null ? undefined : patch.valorEstimado ?? l.valorEstimado } as Lead;
    setLeads((ls) => ls?.map((x) => (x.id === l.id ? next : x)) ?? null);
    try {
      const result = await updateLead({ data: { id: l.id, ...patch } });
      if (patch.etapaCrm) setActivityKey((k) => k + 1);
      if (result.purchaseTracking === 'failed') {
        toast.error('Guardamos el lead como Ganado, pero no pudimos enviar Purchase a Stape. Cambia la etapa y vuelve a Ganado para reintentarlo.');
      }
      return true;
    }
    catch { setLeads((ls) => ls?.map((x) => (x.id === l.id ? prev : x)) ?? null); toast.error('No pudimos guardar el cambio.'); return false; }
  };

  const update = (l: Lead, patch: LeadPatch) => {
    if (patch.etapaCrm === 'Ganado') {
      if (!l.califica) {
        toast.error('Solo podemos marcar como Ganado a los leads calificados.');
        return;
      }
      setWonLead(l);
      setSaleAmount('');
      return;
    }
    void persistUpdate(l, patch);
  };

  const confirmWon = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!wonLead) return;
    const amount = Number(saleAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Necesitamos el monto real de la venta, mayor a cero.');
      return;
    }
    setSavingWon(true);
    const saved = await persistUpdate(wonLead, { etapaCrm: 'Ganado', valorEstimado: amount });
    setSavingWon(false);
    if (saved) setWonLead(null);
  };

  const removeLead = async (l: Lead) => {
    try {
      await deleteLead({ data: { id: l.id } });
      setLeads((ls) => ls?.filter((item) => item.id !== l.id) ?? null);
      setActivityKey((k) => k + 1);
      if (selId === l.id) setSelId(null);
      toast.success('Eliminamos el lead y cancelamos sus citas asociadas.');
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No pudimos eliminar el lead.');
      return false;
    }
  };

  const ls = leads ?? [];
  const open = ls.filter((l) => inPipeline(l) && l.etapaCrm !== 'Perdido' && l.etapaCrm !== 'Ganado');
  const stats = [
    ['Leads totales', String(ls.length)],
    ['En embudo', String(open.length)],
    ['Valor del embudo', fmtMoney(open.reduce((s, l) => s + (l.valorEstimado ?? 0), 0))],
    ['Ganado', fmtMoney(ls.filter((l) => l.etapaCrm === 'Ganado').reduce((s, l) => s + (l.valorEstimado ?? 0), 0))],
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-[1400px] space-y-6 px-4 py-8">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-2">
            <span className="eyebrow">Sistema de ventas · Ecoss Lead</span>
            <h1 className="text-2xl font-bold">CRM de leads</h1>
          </div>
          <Button data-btn variant="outline" size="sm" onClick={() => load(true)} disabled={refreshing}><RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Actualizar</Button>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map(([k, v]) => <div key={k} className="rounded-xl border bg-card p-4"><p className="mono-label text-muted-foreground">{k}</p><p className="mt-2 text-2xl font-bold">{leads ? v : '–'}</p></div>)}
        </div>
        {due.length > 0 && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="flex items-center gap-2 font-semibold text-destructive"><BellRing className="h-4 w-4" /> Seguimientos para hoy o atrasados ({due.length})</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {due.map((l) => (
                <button key={l.id} onClick={() => setSelId(l.id)} className="rounded-full border bg-card px-3 py-1 text-sm hover:border-primary">
                  {l.nombresCompletos || l.correo} · {new Date(l.proximoSeguimiento!).toLocaleDateString('es', { timeZone: 'UTC', day: 'numeric', month: 'short' })}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="relative max-w-md"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Buscar nombre, correo, ciudad, origen…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Tabs defaultValue="embudo">
          <TabsList><TabsTrigger value="embudo">Embudo</TabsTrigger><TabsTrigger value="lista">Todos los leads</TabsTrigger></TabsList>
          <TabsContent value="embudo" className="mt-4">
            {!leads ? <div className="flex gap-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 w-64" />)}</div>
              : <Kanban leads={pipeline} onOpen={(l) => setSelId(l.id)} onMove={(l, s) => update(l, { etapaCrm: s })} />}
          </TabsContent>
          <TabsContent value="lista" className="mt-4"><LeadTable leads={leads} rows={search} onOpen={(l) => setSelId(l.id)} /></TabsContent>
        </Tabs>
      </div>
      <LeadSheet
        lead={sel}
        onClose={() => setSelId(null)}
        onUpdate={update}
        onDelete={removeLead}
        activityKey={activityKey}
        onBookingConfirmed={() => { void load(); setActivityKey((k) => k + 1); }}
      />
      <Dialog open={!!wonLead} onOpenChange={(open) => { if (!open && !savingWon) setWonLead(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar venta</DialogTitle>
            <DialogDescription>
              Necesitamos que ingreses el monto real acordado con {wonLead?.nombresCompletos || 'este lead'}. Lo guardaremos con la etapa Ganado y lo usaremos para registrar la venta.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void confirmWon(event)} className="space-y-4">
            <label htmlFor="sale-amount" className="block space-y-2 text-sm font-medium">
              Monto real de la venta (USD)
              <Input
                id="sale-amount"
                autoFocus
                type="number"
                min="0.01"
                step="0.01"
                required
                value={saleAmount}
                onChange={(event) => setSaleAmount(event.target.value)}
                placeholder="Ej. 500.00"
              />
            </label>
            <DialogFooter>
              <Button data-btn type="button" variant="outline" disabled={savingWon} onClick={() => setWonLead(null)}>Cancelar</Button>
              <Button data-btn type="submit" disabled={savingWon || !saleAmount}>
                {savingWon && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar monto y marcar Ganado
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
