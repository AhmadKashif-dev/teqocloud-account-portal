import { LogOut, Menu, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { NavLink } from 'react-router';
import { Button } from '@/components/ui/button';
import type { NavItem } from './Layout';

type DrawerState = 'closed' | 'open' | 'closing';

/** Slightly longer than the close animation in index.css (220ms), in case animationend never fires. */
const CLOSE_FALLBACK_MS = 300;

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Burger menu + side drawer for small screens.
 *
 * Built on the native <dialog> element opened with showModal(): the browser gives it a
 * focus trap, an inert background, Escape handling and a ::backdrop, all without inline
 * <style> tags. (shadcn's Sheet uses a Radix modal Dialog, whose scroll lock injects a
 * <style> tag that the site's Content-Security-Policy blocks.)
 *
 * Animation: data-state="open" plays the slide-in (CSS keyframes in index.css). Closing
 * sets data-state="closing", waits for the slide-out to finish, then really closes the
 * dialog, which also returns focus to the burger button.
 */
export function MobileNavDrawer({ items, onLogout }: { items: NavItem[]; onLogout?: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<DrawerState>('closed');
  const titleId = useId();
  const fallback = useRef<number | undefined>(undefined);

  function openDrawer() {
    setState('open');
    dialogRef.current?.showModal();
  }

  const finishClose = useCallback(() => {
    window.clearTimeout(fallback.current);
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    setState('closed');
  }, []);

  const closeDrawer = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    if (prefersReducedMotion()) {
      finishClose();
      return;
    }
    setState('closing');
    window.clearTimeout(fallback.current);
    fallback.current = window.setTimeout(finishClose, CLOSE_FALLBACK_MS);
  }, [finishClose]);

  useEffect(() => () => window.clearTimeout(fallback.current), []);

  // Lock page scrolling while the drawer is open (CSSOM, allowed by the CSP).
  const isOpen = state !== 'closed';
  useEffect(() => {
    if (!isOpen) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previous;
    };
  }, [isOpen]);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={openDrawer}
      >
        <Menu aria-hidden="true" />
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        data-state={state}
        // Escape: animate out instead of the browser's instant close.
        onCancel={(event) => {
          event.preventDefault();
          closeDrawer();
        }}
        // Safety net if the dialog is closed some other way.
        onClose={() => setState('closed')}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && state === 'closing') finishClose();
        }}
        // A tap on the backdrop lands on the <dialog> itself: close.
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
        className="drawer fixed inset-y-0 start-auto end-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] border-s bg-card p-0 text-card-foreground shadow-2xl outline-none focus:outline-none"
      >
        {isOpen ? (
          <div className="flex h-full flex-col gap-6 p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between">
              <h2 id={titleId} className="text-lg font-semibold">
                Menu
              </h2>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close menu"
                autoFocus
                onClick={closeDrawer}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <nav aria-label="Mobile">
              <ul className="grid gap-1">
                {items.map((item) => (
                  <li key={item.to}>
                    <Button
                      asChild
                      variant={item.primary ? 'default' : 'ghost'}
                      className="h-11 w-full justify-start text-base aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
                    >
                      {/* While the modal drawer is open, its links are the only way to navigate. */}
                      <NavLink to={item.to} end={item.to === '/'} onClick={closeDrawer}>
                        {item.label}
                      </NavLink>
                    </Button>
                  </li>
                ))}
              </ul>
            </nav>
            {onLogout ? (
              <Button
                variant="outline"
                className="mt-auto h-11 w-full justify-start text-base"
                onClick={() => {
                  closeDrawer();
                  onLogout();
                }}
              >
                <LogOut aria-hidden="true" />
                Log out
              </Button>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}
