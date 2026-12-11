import { useState, type ReactNode } from 'react';
import { Calendar, ChevronDown, LogOut, Settings2, Ticket } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

interface AppShellProps {
  children: ReactNode;
  hideBottomNav?: boolean;
}

export function AppShell({ children, hideBottomNav = false }: AppShellProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isAdmin = user?.role === 'admin';

  const handleSignOut = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative flex min-h-[44px] items-center px-3 text-sm font-semibold transition-colors ${
      isActive ? 'text-ink-900' : 'text-ink-500 hover:text-ink-900'
    }`;

  return (
    <div className="min-h-screen bg-paper text-ink-900 pb-20 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 md:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link
              to="/"
              className="flex items-center gap-2 font-display text-xl font-extrabold tracking-tight text-ink-900"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-ink-900 text-marigold-400">
                <Ticket className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Encore</span>
            </Link>

            <nav aria-label="Main navigation" className="hidden items-center gap-2 md:flex">
              <NavLink to="/" end className={navLinkClass}>
                {({ isActive }) => (
                  <>
                    <span>Events</span>
                    {isActive && (
                      <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-marigold-400" />
                    )}
                  </>
                )}
              </NavLink>
              <NavLink to="/bookings" className={navLinkClass}>
                {({ isActive }) => (
                  <>
                    <span>My bookings</span>
                    {isActive && (
                      <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-marigold-400" />
                    )}
                  </>
                )}
              </NavLink>
              {isAdmin && (
                <NavLink to="/admin/events" className={navLinkClass}>
                  {({ isActive }) => (
                    <>
                      <span>Manage events</span>
                      {isActive && (
                        <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-marigold-400" />
                      )}
                    </>
                  )}
                </NavLink>
              )}
            </nav>
          </div>

          {user && (
            <div className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex min-h-[44px] items-center gap-2 rounded-[12px] border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink-900 hover:bg-ink-100/60"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white uppercase">
                  {user.name.slice(0, 1)}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">{user.name}</span>
                {isAdmin && (
                  <span className="hidden rounded-full bg-marigold-400 px-2 py-0.5 text-[11px] font-bold text-ink-900 sm:inline">
                    Admin
                  </span>
                )}
                <ChevronDown className="h-4 w-4 text-ink-500" aria-hidden="true" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    aria-hidden="true"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 z-20 mt-2 w-64 rounded-[16px] border border-line bg-card p-3 shadow-lg"
                  >
                    <div className="border-b border-line pb-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-ink-900">{user.name}</p>
                        <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold uppercase text-ink-500 border border-line">
                          {user.role}
                        </span>
                      </div>
                      <p className="truncate text-xs text-ink-500">{user.email}</p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleSignOut()}
                      className="mt-2 flex min-h-[44px] w-full items-center gap-2 rounded-[10px] px-3 text-sm font-medium text-danger-600 hover:bg-danger-600/5"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
        {children}
      </main>

      {!hideBottomNav && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xs md:hidden"
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `relative flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold ${
                isActive ? 'text-brand-600' : 'text-ink-500'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 h-0.5 w-10 rounded-full bg-marigold-400" />
                )}
                <Calendar className="h-5 w-5" aria-hidden="true" />
                <span>Events</span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/bookings"
            className={({ isActive }) =>
              `relative flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold ${
                isActive ? 'text-brand-600' : 'text-ink-500'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute top-0 h-0.5 w-10 rounded-full bg-marigold-400" />
                )}
                <Ticket className="h-5 w-5" aria-hidden="true" />
                <span>My bookings</span>
              </>
            )}
          </NavLink>

          {isAdmin && (
            <NavLink
              to="/admin/events"
              className={({ isActive }) =>
                `relative flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold ${
                  isActive ? 'text-brand-600' : 'text-ink-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 h-0.5 w-10 rounded-full bg-marigold-400" />
                  )}
                  <Settings2 className="h-5 w-5" aria-hidden="true" />
                  <span>Manage</span>
                </>
              )}
            </NavLink>
          )}
        </nav>
      )}
    </div>
  );
}
