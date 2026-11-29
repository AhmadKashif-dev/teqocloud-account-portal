import { LogOut, Menu, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { Button } from '@/components/ui/button';
import type { NavItem } from './Layout';

/**
 * Burger menu + side drawer for small screens.
 *
 * Built on the native <dialog> element opened with showModal(): the browser gives it a
 * focus trap, an inert background, Escape to close and a ::backdrop, all without inline
 * <style> tags. (shadcn's Sheet uses a Radix modal Dialog, whose scroll lock injects a
 * <style> tag that the site's Content-Security-Policy blocks.) Focus returns to the burger
 * button when the drawer closes.
 */
export function MobileNavDrawer({ items, onLogout }: { items: NavItem[]; onLogout?: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const { pathname } = useLocation();

  function openDrawer() {
    dialogRef.current?.showModal();
    setOpen(true);
  }

  function closeDrawer() {
    dialogRef.current?.close();
  }

  // Close after navigating.
  useEffect(() => {
    closeDrawer();
  }, [pathname]);

  // Lock page scrolling while the drawer is open (CSSOM, allowed by the CSP).
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Open menu"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openDrawer}
      >
        <Menu aria-hidden="true" />
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        // A click on the backdrop lands on the <dialog> itself: close.
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDrawer();
        }}
        className="fixed inset-y-0 start-auto end-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] border-s bg-card p-0 text-card-foreground shadow-xl transition-transform duration-200 backdrop:bg-black/50 open:translate-x-0 starting:open:translate-x-full"
      >
        {open ? (
          <div className="flex h-full flex-col gap-6 p-5">
            <div className="flex items-center justify-between">
              <h2 id={titleId} className="text-lg font-semibold">
                Menu
              </h2>
              <Button variant="ghost" size="icon" aria-label="Close menu" onClick={closeDrawer}>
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
                      className="w-full justify-start aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
                    >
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
                className="mt-auto w-full justify-start"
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
