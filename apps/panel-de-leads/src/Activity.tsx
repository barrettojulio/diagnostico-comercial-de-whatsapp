import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Textarea } from '@project/components/ui/textarea';
import { Skeleton } from '@project/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { addActivity } from './functions/addActivity.functions';
import { listActivity, type ListActivityOutputType } from './functions/listActivity.functions';

const TYPES = ['Nota', 'Llamada', 'WhatsApp', 'Correo', 'Reunión'];

export default function Activity({ leadId, refreshKey }: { leadId: string; refreshKey: number }) {
  const [items, setItems] = useState<ListActivityOutputType['items'] | null>(null);
  const [tipo, setTipo] = useState('Nota');
  const [nota, setNota] = useState('');
  const [saving, setSaving] = useState(false);

  const load = () => listActivity({ data: { leadId } }).then((r) => setItems(r.items)).catch(() => setItems([]));
  useEffect(() => { setItems(null); load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [leadId, refreshKey]);

  const save = async () => {
    if (!nota.trim()) return;
    setSaving(true);
    try { await addActivity({ data: { leadId, tipo, nota: nota.trim() } }); setNota(''); await load(); }
    catch { toast.error('No pude guardar la nota.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-lg border p-3">
        <Textarea rows={3} placeholder="Escribe una nota o registra una llamada…" value={nota} maxLength={5000} onChange={(e) => setNota(e.target.value)} />
        <div className="flex gap-2">
          <Select value={tipo} onValueChange={setTipo}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
          <Button data-btn className="ml-auto" disabled={saving || !nota.trim()} onClick={save}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Guardar</Button>
        </div>
      </div>
      {items === null ? <Skeleton className="h-16" /> : items.length === 0 ? <p className="text-sm text-muted-foreground">Aún no hay actividad registrada.</p> : (
        <ol className="space-y-3 border-l pl-4">
          {items.map((a) => (
            <li key={a.id} className="relative">
              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
              <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">{a.tipo}</span> · {a.fecha && new Date(a.fecha).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}{a.autor && ` · ${a.autor}`}</p>
              <p className="whitespace-pre-wrap text-sm">{a.nota}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
