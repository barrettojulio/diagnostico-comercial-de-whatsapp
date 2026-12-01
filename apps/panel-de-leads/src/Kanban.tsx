import { useState } from 'react';
import { DndContext, DragOverlay, PointerSensor, pointerWithin, rectIntersection, useDndContext, useDraggable, useDroppable, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core';
import { CalendarClock } from 'lucide-react';
import type { Lead } from './LeadSheet';
import { fmtMoney, isDue } from './utils';

export const STAGES = ['Nuevo', 'Contactado', 'Auditoría agendada', 'Propuesta', 'Ganado', 'Perdido'] as const;

const collision: CollisionDetection = (args) => { const p = pointerWithin(args); return p.length ? p : rectIntersection(args); };

function Card({ lead, onOpen, overlay }: { lead: Lead; onOpen?: () => void; overlay?: boolean }) {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: lead.id, disabled: overlay });
  const due = isDue(lead.proximoSeguimiento);
  return (
    <div ref={overlay ? undefined : setNodeRef} {...(overlay ? {} : attributes)} {...(overlay ? {} : listeners)} onClick={onOpen}
      className={`cursor-grab space-y-1.5 rounded-lg border bg-card p-3 text-sm shadow-sm transition-shadow hover:shadow-md ${isDragging ? 'opacity-30' : ''} ${overlay ? 'rotate-2 shadow-lg' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium leading-tight">{lead.nombresCompletos || lead.correo || 'Sin nombre'}</p>
        {lead.etapaDeCompra != null && <span className="shrink-0 rounded bg-accent px-1.5 text-xs font-semibold text-primary">{lead.etapaDeCompra}/5</span>}
      </div>
      {lead.valorEstimado != null && <p className="text-xs font-semibold">{fmtMoney(lead.valorEstimado)}</p>}
      {lead.proximoSeguimiento && (
        <p className={`flex items-center gap-1 text-xs ${due ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>
          <CalendarClock className="h-3 w-3" /> {new Date(lead.proximoSeguimiento).toLocaleDateString('es', { timeZone: 'UTC', day: 'numeric', month: 'short' })}
        </p>
      )}
    </div>
  );
}

function Column({ stage, leads, onOpen }: { stage: string; leads: Lead[]; onOpen: (l: Lead) => void }) {
  const { setNodeRef, isOver: direct } = useDroppable({ id: stage });
  const { over, active } = useDndContext();
  const isOver = direct || (over != null && over.id !== active?.id && leads.some((l) => l.id === over.id));
  const total = leads.reduce((s, l) => s + (l.valorEstimado ?? 0), 0);
  return (
    <div className="flex w-64 shrink-0 flex-col rounded-xl bg-muted/60">
      <div className="px-3 pt-3">
        <div className="flex items-center justify-between"><p className="text-sm font-semibold">{stage}</p><span className="text-xs text-muted-foreground">{leads.length}</span></div>
        <p className="text-xs text-muted-foreground">{fmtMoney(total)}</p>
      </div>
      <div ref={setNodeRef} className={`m-2 flex min-h-[200px] flex-1 flex-col gap-2 rounded-lg p-1 transition-colors ${isOver ? 'bg-accent' : ''}`}>
        {leads.map((l) => <Card key={l.id} lead={l} onOpen={() => onOpen(l)} />)}
      </div>
    </div>
  );
}

export default function Kanban({ leads, onMove, onOpen }: { leads: Lead[]; onMove: (l: Lead, stage: string) => void; onOpen: (l: Lead) => void }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [activeId, setActiveId] = useState<string | null>(null);
  const end = (e: DragEndEvent) => {
    setActiveId(null);
    if (!e.over) return;
    const lead = leads.find((l) => l.id === e.active.id);
    const target = STAGES.includes(e.over.id as never) ? String(e.over.id) : leads.find((l) => l.id === e.over!.id)?.etapaCrm;
    if (lead && target && target !== lead.etapaCrm) onMove(lead, target);
  };
  const activeLead = leads.find((l) => l.id === activeId);
  return (
    <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e) => setActiveId(String(e.active.id))} onDragEnd={end} onDragCancel={() => setActiveId(null)}>
      <div className="flex gap-3 overflow-x-auto pb-4">
        {STAGES.map((s) => <Column key={s} stage={s} leads={leads.filter((l) => l.etapaCrm === s)} onOpen={onOpen} />)}
      </div>
      <DragOverlay>{activeLead && <Card lead={activeLead} overlay />}</DragOverlay>
    </DndContext>
  );
}
