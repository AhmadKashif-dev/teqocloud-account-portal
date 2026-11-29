import { LoaderCircle, LogOut } from 'lucide-react';
import { Suspense } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { useAuth } from '../auth/AuthContext';
import { ThemeToggle } from '../theme/ThemeToggle';
import { MobileNavDrawer } from './MobileNavDrawer';

export interface NavItem {
  to: string;
  label: string;
  /** Shown as a filled button (e.g. Register). */
  primary?: boolean;
  /** Shown as an outlined button (e.g. Log in). */
  outline?: boolean;
}

const SIGNED_IN: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/profile', label: 'Profile' },
  { to: '/change-password', label: 'Change password' },
];

const SIGNED_OUT: NavItem[] = [
  { to: '/', label: 'Home' },
  { to: '/login', label: 'Log in', outline: true },
  { to: '/register', label: 'Register', primary: true },
];

const current = 'aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground';

export function Layout() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const items = session ? SIGNED_IN : SIGNED_OUT;

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            Account Portal
          </Link>
          <div className="flex items-center gap-1">
            {/* Desktop navigation */}
            <nav aria-label="Main" className="hidden md:block">
              <ul className="flex items-center gap-2">
                {items.map((item) => (
                  <li key={item.to}>
                    <Button
                      asChild
                      variant={item.primary ? 'default' : item.outline ? 'outline' : 'ghost'}
                      className={item.primary ? undefined : current}
                    >
                      <NavLink to={item.to} end={item.to === '/'}>
                        {item.label}
                      </NavLink>
                    </Button>
                  </li>
                ))}
                {session ? (
                  <li>
                    <Button variant="outline" onClick={handleLogout}>
                      <LogOut aria-hidden="true" />
                      Log out
                    </Button>
                  </li>
                ) : null}
              </ul>
            </nav>
            <ThemeToggle />
            {/* Mobile navigation */}
            <MobileNavDrawer items={items} onLogout={session ? handleLogout : undefined} />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 px-4 py-10 outline-none">
        {/* Pages load lazily; the header stays while a page's code downloads. */}
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}

function PageLoading() {
  return (
    <p role="status" className="flex items-center justify-center gap-2 text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      Loading…
    </p>
  );
}
