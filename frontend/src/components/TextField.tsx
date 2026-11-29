import { useId, type ComponentProps, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { FieldShell, fieldIds } from './FieldShell';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'required'> {
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
}

/**
 * A labelled shadcn Input. The hint and error are announced through aria-describedby,
 * aria-invalid marks an error, and aria-required marks a required field. (The native
 * `required` attribute is not used, so the browser's own popups don't compete with the
 * form's live validation.)
 */
export function TextField({ label, error, hint, id, required, ...input }: TextFieldProps) {
  const generatedId = useId();
  const ids = fieldIds(id ?? generatedId, hint, error);

  return (
    <FieldShell label={label} required={required} hint={hint} error={error} ids={ids}>
      <Input
        id={ids.inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={ids.describedBy}
        aria-required={required || undefined}
        {...input}
      />
    </FieldShell>
  );
}
