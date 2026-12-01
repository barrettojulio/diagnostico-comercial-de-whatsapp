import { useMemo, useState } from 'react';
import { getCountries, getCountryCallingCode } from 'libphonenumber-js';
import { ChevronDown } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@project/components/ui/popover';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@project/components/ui/command';

const flag = (iso: string) => String.fromCodePoint(...[...iso].map((c) => 0x1f1a5 + c.charCodeAt(0)));
const names = new Intl.DisplayNames(['es'], { type: 'region' });

export const COUNTRIES = getCountries()
  .map((iso) => ({ iso, name: names.of(iso) ?? iso, code: `+${getCountryCallingCode(iso)}`, flag: flag(iso) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'es'));

export default function CountryCodePicker({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const current = useMemo(() => COUNTRIES.find((c) => c.iso === value), [value]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label="Código de país" className="h-11 w-28 shrink-0 justify-between bg-card px-3 font-normal">
          <span>{current?.flag} {current?.code}</span>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar país..." />
          <CommandList>
            <CommandEmpty>No se encontró el país.</CommandEmpty>
            {COUNTRIES.map((c) => (
              <CommandItem key={c.iso} value={`${c.name} ${c.code}`} onSelect={() => { onChange(c.iso); setOpen(false); }}>
                <span className="mr-2">{c.flag}</span>
                <span className="flex-1">{c.name}</span>
                <span className="text-muted-foreground">{c.code}</span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
