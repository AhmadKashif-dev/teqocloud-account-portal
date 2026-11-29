import { LoaderCircle, LogOut } from 'lucide-react';
import { Suspense } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '../theme/ThemeToggle';
import { useAuth } from '../auth/AuthContext';

const navButton = 'aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground';

export function Layout() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();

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
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            Account Portal
          </Link>
          <nav aria-label="Main">
            <ul className="flex flex-wrap items-center gap-2">
              {session ? (
                <>
                  <li>
                    <Button asChild variant="ghost" className={navButton}>
                      <NavLink to="/profile">Profile</NavLink>
                    </Button>
                  </li>
                  <li>
                    <Button asChild variant="ghost" className={navButton}>
                      <NavLink to="/change-password">Change password</NavLink>
                    </Button>
                  </li>
                  <li>
                    <Button variant="outline" onClick={handleLogout}>
                      <LogOut aria-hidden="true" />
                      Log out
                    </Button>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Button asChild variant="outline">
                      <NavLink to="/login">Log in</NavLink>
                    </Button>
                  </li>
                  <li>
                    <Button asChild>
                      <NavLink to="/register">Register</NavLink>
                    </Button>
                  </li>
                </>
              )}
              <li>
                <ThemeToggle />
              </li>
            </ul>
          </nav>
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
