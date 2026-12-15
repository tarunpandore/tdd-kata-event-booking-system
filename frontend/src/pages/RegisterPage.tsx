import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Ticket } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints';
import { Banner } from '../components/Banner';
import { LoadingButton } from '../components/LoadingButton';
import { ApiClientError, getErrorCopy } from '../lib/errors';

export function RegisterPage() {
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [emailExists, setEmailExists] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    setEmailExists(false);

    const next: { name?: string; email?: string; password?: string } = {};
    if (!name.trim() || name.trim().length > 100) {
      next.name = 'Name must be between 1 and 100 characters.';
    }
    if (!email.trim() || !email.includes('@')) {
      next.email = 'Enter a valid email address.';
    }
    const byteLen = new TextEncoder().encode(password).length;
    if (byteLen < 8 || byteLen > 72) {
      next.password = 'Password must be between 8 and 72 bytes.';
    }
    if (Object.keys(next).length > 0) {
      setFieldErrors(next);
      return;
    }

    setFieldErrors({});
    setPending(true);
    try {
      await authApi.register({ name: name.trim(), email: email.trim(), password });
      navigate('/login', {
        replace: true,
        state: { registeredEmail: email.trim().toLowerCase() },
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'EMAIL_EXISTS') {
        setEmailExists(true);
        setFieldErrors({ email: getErrorCopy(err) });
      } else if (
        err instanceof ApiClientError &&
        err.code === 'VALIDATION_ERROR' &&
        Array.isArray(err.details) &&
        err.details.length > 0
      ) {
        const mapped: { name?: string; email?: string; password?: string } = {};
        for (const d of err.details) {
          if (d.path === 'name') mapped.name = d.message;
          if (d.path === 'email') mapped.email = d.message;
          if (d.path === 'password') mapped.password = d.message;
        }
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
        } else {
          setBannerError(getErrorCopy(err));
        }
      } else {
        setBannerError(getErrorCopy(err));
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-2">
      <div className="flex flex-col justify-between bg-ink-900 px-6 py-8 text-white md:px-12 lg:py-14">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-marigold-400 text-ink-900">
            <Ticket className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-display text-2xl font-extrabold tracking-tight">Encore</span>
        </div>

        <div className="my-8 max-w-md space-y-4 lg:my-0">
          <h1 className="font-display text-3xl leading-tight font-extrabold tracking-tight md:text-5xl">
            Find your next night out.
          </h1>
          <p className="text-sm leading-relaxed text-white/75 md:text-base">
            Create an account to browse upcoming events, book general-admission tickets, and manage
            your passes.
          </p>
        </div>

        <p className="hidden text-xs text-white/50 lg:block">
          Encore Ticketing · General Admission
        </p>
      </div>

      <div className="flex items-center justify-center px-4 py-10 md:px-8">
        <div className="w-full max-w-md rounded-[20px] border border-line bg-card p-6 shadow-xs md:p-8">
          <h2 className="font-display text-2xl font-bold text-ink-900">Create account</h2>
          <p className="mt-1 text-sm text-ink-500">Sign up to start booking tickets.</p>

          {bannerError && (
            <div className="mt-4">
              <Banner variant="error">{bannerError}</Banner>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-ink-700">
                Name
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                readOnly={pending}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? 'reg-name-err' : undefined}
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm text-ink-900 placeholder:text-ink-300 read-only:bg-paper"
                placeholder="Aarav Sharma"
              />
              {fieldErrors.name && (
                <p id="reg-name-err" className="mt-1 text-xs font-medium text-danger-600">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-ink-700">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                readOnly={pending}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'reg-email-err' : undefined}
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-line bg-card px-3.5 text-sm text-ink-900 placeholder:text-ink-300 read-only:bg-paper"
                placeholder="you@example.com"
              />
              {fieldErrors.email && (
                <p id="reg-email-err" className="mt-1 text-xs font-medium text-danger-600">
                  {fieldErrors.email}{' '}
                  {emailExists && (
                    <Link to="/login" className="underline font-semibold text-brand-600">
                      Sign in instead
                    </Link>
                  )}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-ink-700">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  readOnly={pending}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby="reg-pw-help"
                  className="min-h-[44px] w-full rounded-[12px] border border-line bg-card pr-11 pl-3.5 text-sm text-ink-900 placeholder:text-ink-300 read-only:bg-paper"
                  placeholder="At least 8 characters"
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
              <p
                id="reg-pw-help"
                className={`mt-1 text-xs ${
                  fieldErrors.password ? 'font-medium text-danger-600' : 'text-ink-500'
                }`}
              >
                {fieldErrors.password ?? 'At least 8 characters'}
              </p>
            </div>

            <LoadingButton
              type="submit"
              pending={pending}
              pendingLabel="Creating account…"
              className="w-full"
            >
              Create account
            </LoadingButton>
          </form>

          <p className="mt-6 text-center text-sm text-ink-500">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
