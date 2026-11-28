import type { ReactNode } from 'react';

/**
 * Form-level message. Errors use role="alert" (announced immediately); successes use
 * role="status" (announced politely).
 */
export function FormAlert({
  kind,
  children,
}: {
  kind: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  if (!children) return null;
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`alert alert-${kind}`}>
      {children}
    </div>
  );
}
