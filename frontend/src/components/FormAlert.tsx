import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';

const ICONS = { error: CircleAlert, success: CircleCheck, info: Info } as const;
const VARIANTS = { error: 'destructive', success: 'success', info: 'info' } as const;

/**
 * Form-level message. Errors use role="alert" (announced immediately); successes and
 * notices use role="status" (announced politely).
 */
export function FormAlert({
  kind,
  children,
}: {
  kind: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  if (!children) return null;
  const Icon = ICONS[kind];
  return (
    <Alert variant={VARIANTS[kind]} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
