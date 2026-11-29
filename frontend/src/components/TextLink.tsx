import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import { cn } from 'cn';

/** An inline link inside text (card footers, messages). */
export function TextLink({ className, ...props }: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cn(
        'font-medium text-primary underline-offset-4 hover:underline focus-visible:underline',
        className,
      )}
      {...props}
    />
  );
}
