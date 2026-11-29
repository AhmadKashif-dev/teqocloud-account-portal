import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** Submit button that shows progress and blocks double submits while a request runs. */
export function SubmitButton({
  busy,
  busyLabel,
  children,
}: {
  busy: boolean;
  busyLabel: string;
  children: ReactNode;
}) {
  return (
    <Button type="submit" disabled={busy} aria-busy={busy || undefined}>
      {busy ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
      {busy ? busyLabel : children}
    </Button>
  );
}
