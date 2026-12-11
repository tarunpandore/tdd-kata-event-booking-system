import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Ticket } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';
import { Banner } from '../components/Banner';
import { LoadingButton } from '../components/LoadingButton';
import { getErrorCopy } from '../lib/errors';

interface LoginLocationState {
  from?: string;
  registeredEmail?: string;
}

export function LoginPage() {
  const { setSession, sessionExpiredNotice, clearSessionExpiredNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;

  const [email, setEmail] = useState(state?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    clearSessionExpiredNotice();

    const nextFieldErrors: { email?: string; password?: string } = {};
    if (!email.trim() || !email.includes('@')) {
      nextFieldErrors.email = 'Enter a valid email address.';
    }
    if (!password) {
      nextFieldErrors.password = 'Enter your password.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setPending(true);
    try {
      const session = await authApi.login({ email: email.trim(), password });
      setSession(session.user, session.csrfToken);
      const fallback = session.user.role === 'admin' ? '/admin/events' : '/';
      navigate(state?.from ?? fallback, { replace: true });
    } catch (err) {
      setErrorMsg(getErrorCopy(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-2">
      {/* Brand panel (no event data per G4) */}
      <div className="flex flex-col justify-between bg-ink-900 px-6 py-8 text-white md:px-12 lg:py-14">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-marigold-400 text-ink-900">
            <Ticket className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-display text-2xl font-extrabold tracking-tight">Encore</span>
        </div>

        <div className="my-8 max-w-md space-y-6 lg:my-0">
          <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight md:text-5xl">
            Find your next night out.
          </h1>
          <p className="text-sm leading-relaxed text-white/75 md:text-base">
            General-admission tickets for concerts, conferences, sports, and theatre—book in seconds
            and manage every pass in one place.
          </p>

          {/* Decorative ticket-stub motif */}
          <div
            aria-hidden="true"
            className="hidden max-w-xs overflow-hidden rounded-[18px] border border-white/15 bg-white/5 lg:block"
          >
            <div className="halftone-poster flex items-center justify-between bg-[#A3205E] px-4 py-3">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-3xl font-extrabold">14</span>
                <span className="text-xs font-bold tracking-widest uppercase">DEC · SAT</span>
              </div>
              <span className="rounded-full bg-marigold-400 px-2.5 py-0.5 font-display text-xs font-bold text-ink-900">
                General Admission
              </span>
            </div>
            <div className="border-t border-dashed border-white/20 px-4 py-3">
              <p className="font-mono text-xs text-white/70">ADMIT ONE · ENCORE PASS</p>
            </div>
          </div>
        </div>

        <p className="hidden text-xs text-white/50 lg:block">
          Encore Ticketing · General Admission
        </p>
      </div>

      {/* Form card */}
      <div className="flex items-center justify-center px-4 py-10 md:px-8">
        <div className="w-full max-w-md rounded-[20px] border border-line bg-card p-6 shadow-xs md:p-8">
          <h2 className="font-display text-2xl font-bold text-ink-900">Sign in</h2>
          <p className="mt-1 text-sm text-ink-500">Enter your email and password to continue.</p>

          <div className="mt-4 space-y-3">
            {state?.registeredEmail && !errorMsg && (
              <Banner variant="success">Account created. Sign in to continue.</Banner>
            )}
            {sessionExpiredNotice && !errorMsg && (
              <Banner variant="info">Your session has ended. Please sign in again.</Banner>
            )}
            {errorMsg && <Banner variant="error">{errorMsg}</Banner>}
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-ink-700">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                readOnly={pending}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'login-email-err' : undefined}
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm text-ink-900 placeholder:text-ink-300 read-only:bg-paper"
                placeholder="you@example.com"
              />
              {fieldErrors.email && (
                <p id="login-email-err" className="mt-1 text-xs font-medium text-danger-600">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-ink-700">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  readOnly={pending}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'login-pw-err' : undefined}
                  className="min-h-[44px] w-full rounded-[12px] border border-line bg-card pr-11 pl-3.5 text-sm text-ink-900 placeholder:text-ink-300 read-only:bg-paper"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-lg text-ink-500 hover:text-ink-900"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="login-pw-err" className="mt-1 text-xs font-medium text-danger-600">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <LoadingButton
              type="submit"
              pending={pending}
              pendingLabel="Signing in…"
              className="w-full"
            >
              Sign in
            </LoadingButton>
          </form>

          <p className="mt-6 text-center text-sm text-ink-500">
            New here?{' '}
            <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
