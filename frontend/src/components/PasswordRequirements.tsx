import { Check, X } from 'lucide-react';
import { cn } from 'cn';
import { PASSWORD_RULES } from '../validation';

/**
 * Live checklist of the password policy, ticked off as the user types. Each item says
 * "met" or "not met" to screen readers. It is the same rule list the Zod schema uses.
 */
export function PasswordRequirements({ password }: { password: string }) {
  return (
    <ul className="grid gap-1" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        const Icon = met ? Check : X;
        return (
          <li
            key={rule.id}
            className={cn(
              'flex items-center gap-2',
              met ? 'text-success' : 'text-muted-foreground',
            )}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            <span>
              {rule.label}
              <span className="sr-only">{met ? ' (met)' : ' (not met)'}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
