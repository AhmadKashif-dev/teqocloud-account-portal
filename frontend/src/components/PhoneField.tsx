import { Check, ChevronsUpDown } from 'lucide-react';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import PhoneInput, { getCountryCallingCode, type Country } from 'react-phone-number-input';
import flags from 'react-phone-number-input/flags';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { FieldShell, fieldIds } from './FieldShell';

/**
 * International phone number input: a searchable country picker (flag + calling code)
 * next to the number field. Built on react-phone-number-input, which formats as you type
 * and always returns E.164 (e.g. "+358401234567"), the format the API and Cognito expect.
 * Flags are bundled SVGs, not images from a CDN, so the site's CSP is respected.
 */
export interface PhoneFieldProps {
  label: string;
  value: string;
  onChange(value: string): void;
  onBlur?(): void;
  name?: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  defaultCountry?: Country;
  ref?: React.Ref<HTMLInputElement>;
}

export function PhoneField({
  label,
  value,
  onChange,
  onBlur,
  name,
  required,
  error,
  hint,
  defaultCountry = 'FI',
  ref,
}: PhoneFieldProps) {
  const inputId = useId();
  const ids = fieldIds(inputId, hint, error);

  return (
    <FieldShell label={label} required={required} hint={hint} error={error} ids={ids}>
      <PhoneInput
        // At runtime the library forwards the ref to the <input> (so React Hook Form can focus
        // it); its typings describe the wrapper component instead.
        ref={ref as never}
        id={ids.inputId}
        name={name}
        value={value || undefined}
        onChange={(next) => onChange(next ?? '')}
        onBlur={onBlur}
        defaultCountry={defaultCountry}
        flags={flags}
        flagComponent={FlagIcon}
        countrySelectComponent={CountrySelect}
        inputComponent={NumberInput}
        // Pressing a country keeps the caret in the number field.
        focusInputOnCountrySelection
        addInternationalOption={false}
        autoComplete="tel"
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        aria-required={required || undefined}
        className="flex"
      />
    </FieldShell>
  );
}

function NumberInput({ className, ...props }: ComponentProps<'input'>) {
  return <Input type="tel" className={cn('rounded-s-none rounded-e-md', className)} {...props} />;
}

function FlagIcon({ country, countryName }: { country?: Country; countryName?: string }) {
  const Flag = country ? flags[country] : undefined;
  return (
    <span
      aria-hidden="true"
      className="flex h-4 w-6 shrink-0 overflow-hidden rounded-sm bg-muted [&_svg]:size-full"
    >
      {Flag ? <Flag title={countryName ?? country ?? ''} /> : null}
    </span>
  );
}

interface CountryOption {
  value?: Country;
  label: string;
  divider?: boolean;
}

interface CountrySelectProps {
  value?: Country;
  onChange(country?: Country): void;
  options: CountryOption[];
  disabled?: boolean;
  readOnly?: boolean;
}

/** Searchable country list (shadcn Popover + Command). Type to filter by name or code. */
function CountrySelect({ value, onChange, options, disabled, readOnly }: CountrySelectProps) {
  const [open, setOpen] = useState(false);
  const countries = options.filter(
    (option): option is Required<Pick<CountryOption, 'value' | 'label'>> =>
      Boolean(option.value && !option.divider),
  );
  const selected = countries.find((option) => option.value === value);
  const callingCode = value ? `+${getCountryCallingCode(value)}` : '';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || readOnly}
          aria-label={`Country code: ${selected ? `${selected.label} ${callingCode}` : 'none'}. Change country`}
          className="gap-1.5 rounded-s-md rounded-e-none border-e-0 px-3 focus-visible:z-10"
        >
          <FlagIcon country={value} countryName={selected?.label} />
          <span className="text-sm tabular-nums">{callingCode}</span>
          <ChevronsUpDown aria-hidden="true" className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          <CommandInput placeholder="Search country or code…" aria-label="Search countries" />
          <CommandList>
            <CommandEmpty>No country found.</CommandEmpty>
            <CommandGroup>
              {countries.map((option) => {
                const code = `+${getCountryCallingCode(option.value)}`;
                return (
                  <CommandItem
                    key={option.value}
                    value={`${option.label} ${code} ${option.value}`}
                    onSelect={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                  >
                    <FlagIcon country={option.value} countryName={option.label} />
                    <span className="flex-1 truncate">{option.label}</span>
                    <span className="text-muted-foreground tabular-nums">{code}</span>
                    <Check
                      aria-hidden="true"
                      className={cn(option.value === value ? 'opacity-100' : 'opacity-0')}
                    />
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
