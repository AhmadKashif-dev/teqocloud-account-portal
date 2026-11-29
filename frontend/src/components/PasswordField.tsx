import { Eye, EyeOff } from 'lucide-react';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldShell, fieldIds } from './FieldShell';

interface PasswordFieldProps extends Omit<ComponentProps<'input'>, 'type' | 'required'> {
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
}

/**
 * Password input with an eye button that shows or hides the password. The button says
 * what it will do ("Show password" / "Hide password"), reports its state with aria-pressed,
 * and is a real <button>, so it works with the keyboard (Tab, then Enter or Space).
 */
export function PasswordField({ label, error, hint, id, required, ...input }: PasswordFieldProps) {
  const generatedId = useId();
  const ids = fieldIds(id ?? generatedId, hint, error);
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <FieldShell label={label} required={required} hint={hint} error={error} ids={ids}>
      <div className="relative">
        <Input
          id={ids.inputId}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          aria-required={required || undefined}
          className="pe-10"
          // Hidden passwords keep the browser's default; visible ones stay out of autocorrect.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          {...input}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute inset-y-0 end-0 h-full rounded-s-none text-muted-foreground hover:bg-transparent"
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
          aria-controls={ids.inputId}
          onClick={() => setVisible((v) => !v)}
        >
          <Icon aria-hidden="true" />
        </Button>
      </div>
    </FieldShell>
  );
}
