import { useState } from 'react';
import { z } from 'zod';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';

const schema = z.object({
  nombresCompletos: z.string().trim().min(3, 'Escribe tus nombres completos').max(150),
  whatsApp: z.string().trim().regex(/^\+?[\d\s()-]{7,20}$/, 'Escribe un número de WhatsApp válido'),
  correo: z.string().trim().email('Escribe un correo válido').max(150),
  ciudad: z.string().trim().min(2, 'Escribe tu ciudad').max(100),
});
export type Contact = z.infer<typeof schema>;

const FIELDS: { key: keyof Contact; label: string; placeholder: string; type: string }[] = [
  { key: 'nombresCompletos', label: 'Nombres completos', placeholder: 'Ej. María Fernanda López', type: 'text' },
  { key: 'whatsApp', label: 'Número de WhatsApp', placeholder: 'Ej. +593 99 123 4567', type: 'tel' },
  { key: 'correo', label: 'Correo electrónico', placeholder: 'tu@correo.com', type: 'email' },
  { key: 'ciudad', label: 'Ciudad', placeholder: 'Ej. Guayaquil', type: 'text' },
];

export default function ContactForm({ sending, onBack, onSubmit }: { sending: boolean; onBack: () => void; onSubmit: (c: Contact) => void }) {
  const [values, setValues] = useState<Contact>({ nombresCompletos: '', whatsApp: '', correo: '', ciudad: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof Contact, string>>>({});

  const handle = (e: React.FormEvent) => {
    e.preventDefault();
    const r = schema.safeParse(values);
    if (!r.success) {
      const errs: typeof errors = {};
      r.error.issues.forEach((i) => (errs[i.path[0] as keyof Contact] ??= i.message));
      return setErrors(errs);
    }
    setErrors({});
    onSubmit(r.data);
  };

  return (
    <form onSubmit={handle} noValidate className="space-y-5">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold leading-snug">¡Ya casi terminamos!</h2>
        <p className="text-muted-foreground">Déjanos tus datos para enviarte los resultados de tu diagnóstico.</p>
      </div>
      {FIELDS.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label htmlFor={f.key}>{f.label}</Label>
          <Input id={f.key} type={f.type} placeholder={f.placeholder} value={values[f.key]} aria-invalid={!!errors[f.key]}
            className="h-11 bg-card" onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
          {errors[f.key] && <p className="text-sm text-destructive">{errors[f.key]}</p>}
        </div>
      ))}
      <div className="flex items-center justify-between pt-3">
        <Button type="button" variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
        <Button type="submit" disabled={sending}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Enviar</Button>
      </div>
    </form>
  );
}
