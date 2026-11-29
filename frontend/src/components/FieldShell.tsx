import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';

export interface FieldIds {
  inputId: string;
  hintId?: string;
  errorId?: string;
  /** Value for the input's aria-describedby: hint first, then error. */
  describedBy?: string;
}

export function fieldIds(inputId: string, hint?: ReactNode, error?: string): FieldIds {
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return {
    inputId,
    hintId,
    errorId,
    describedBy: [hintId, errorId].filter(Boolean).join(' ') || undefined,
  };
}

/**
 * Label, hint and error around any input. Required fields get a visual "*" (hidden from
 * screen readers, which hear "required" from aria-required on the input instead).
 */
export function FieldShell({
  label,
  required,
  hint,
  error,
  ids,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  ids: FieldIds;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={ids.inputId}>
        {label}
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        ) : null}
      </Label>
      {children}
      {hint ? (
        <div id={ids.hintId} className="text-sm text-muted-foreground">
          {hint}
        </div>
      ) : null}
      {error ? (
        <p id={ids.errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
