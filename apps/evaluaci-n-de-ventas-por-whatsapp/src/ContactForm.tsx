import { useState } from 'react';
import { z } from 'zod/v3';
import { AsYouType, isValidPhoneNumber, type CountryCode } from 'libphonenumber-js';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import CountryCodePicker, { COUNTRIES } from './CountryCodePicker';

const schema = z.object({
  nombresCompletos: z.string().trim().min(3, 'Necesitamos tu nombre y apellido').max(150),
  whatsApp: z.string().trim().min(1, 'Necesitamos tu número de WhatsApp').max(25),
  correo: z.string().trim().email('Necesitamos un correo válido').max(150),
  ciudad: z.string().trim().max(100).optional(),
  nombreNegocio: z.string().trim().min(2, 'Necesitamos el nombre del negocio').max(150),
});
export type Contact = z.infer<typeof schema>;

const FIELDS: { key: keyof Contact; label: string; placeholder: string; type: string; required?: boolean }[] = [
  { key: 'nombresCompletos', required: true, label: 'Nombre y apellido', placeholder: 'Ej. María López', type: 'text' },
  { key: 'whatsApp', required: true, label: 'Número de WhatsApp', placeholder: 'Ej. 99 123 4567', type: 'tel' },
  { key: 'correo', required: true, label: 'Correo electrónico', placeholder: 'tu@correo.com', type: 'email' },
  { key: 'ciudad', label: 'Ciudad', placeholder: 'Ej. Guayaquil', type: 'text' },
  { key: 'nombreNegocio', required: true, label: 'Nombre del negocio', placeholder: 'Ej. Mi tienda', type: 'text' },
];

const formatPhone = (raw: string, iso: string) => {
  const digits = raw.replace(/\D/g, '').slice(0, 15);
  return new AsYouType(iso as CountryCode).input(digits);
};

export default function ContactForm({ initial, sending, onBack, onSubmit }: { initial?: Partial<Contact> | null; sending: boolean; onBack: () => void; onSubmit: (c: Contact) => void }) {
  const initialPhone = initial?.whatsApp ?? '';
  const initialPhoneDigits = initialPhone.replace(/\D/g, '');
  const initialCountryCode = initialPhone.match(/^(\+\d{1,3})\s+/)?.[1]
    ?? (initialPhoneDigits.startsWith('593') ? '+593' : undefined);
  const initialPhoneNumber = initialCountryCode
    ? initialPhoneDigits.slice(initialCountryCode.replace(/\D/g, '').length)
    : initialPhoneDigits.replace(/^0/, '');
  const [values, setValues] = useState<Contact>({ nombresCompletos: initial?.nombresCompletos ?? '', whatsApp: initialPhoneNumber, correo: initial?.correo ?? '', ciudad: initial?.ciudad ?? '', nombreNegocio: initial?.nombreNegocio ?? '' });
  const [iso, setIso] = useState<string>(() => COUNTRIES.find((c) => c.code === initialCountryCode)?.iso ?? 'EC');
  const [errors, setErrors] = useState<Partial<Record<keyof Contact, string>>>({});

  const handle = (e: React.FormEvent) => {
    e.preventDefault();
    const r = schema.safeParse(values);
    const errs: typeof errors = {};
    if (!r.success) r.error.issues.forEach((i) => (errs[i.path[0] as keyof Contact] ??= i.message));
    if (!errs.whatsApp && !isValidPhoneNumber(values.whatsApp, iso as CountryCode)) errs.whatsApp = 'Necesitamos un número de WhatsApp válido para el país elegido';
    if (!r.success || Object.keys(errs).length) return setErrors(errs);
    setErrors({});
    onSubmit({ ...r.data, whatsApp: `${COUNTRIES.find((c) => c.iso === iso)?.code} ${r.data.whatsApp}`, ciudad: r.data.ciudad || undefined });
  };

  return (
    <form onSubmit={handle} noValidate className="space-y-5">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold leading-snug">Información de contacto</h2>
        <p className="text-muted-foreground">Usaré tu información para preparar tu diagnóstico y compartir contigo contenido útil sobre ventas y marketing.</p>
      </div>
      {FIELDS.map((f) => (
        <div key={f.key} className="space-y-1.5">
          <Label htmlFor={f.key}>
            {f.label}{f.required ? <span className="ml-0.5 text-primary">*</span> : <span className="ml-1 font-normal text-muted-foreground">(opcional)</span>}
          </Label>
          <div className="flex gap-2">
          {f.key === 'whatsApp' && (
            <CountryCodePicker value={iso} onChange={(c) => { setIso(c); setValues((v) => ({ ...v, whatsApp: formatPhone(v.whatsApp, c) })); }} />
          )}
          <Input id={f.key} type={f.type} placeholder={f.placeholder} value={values[f.key] ?? ''} aria-invalid={!!errors[f.key]}
            className="h-11 rounded-[5px] bg-card" inputMode={f.key === 'whatsApp' ? 'numeric' : undefined}
            onChange={(e) => setValues({ ...values, [f.key]: f.key === 'whatsApp' ? formatPhone(e.target.value, iso) : e.target.value })} />
          </div>
          {errors[f.key] && <p className="text-sm text-destructive">{errors[f.key]}</p>}
        </div>
      ))}
      <p className="text-xs text-muted-foreground">🔒 No te enviaré spam; solo te escribiré sobre tu diagnóstico y contenido útil de ventas.</p>
      <div className="flex items-center justify-between pt-3">
        <Button data-btn type="button" variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> Atrás</Button>
        <Button data-btn type="submit" disabled={sending}>Siguiente <ArrowRight className="ml-2 h-4 w-4" /></Button>
      </div>
    </form>
  );
}
