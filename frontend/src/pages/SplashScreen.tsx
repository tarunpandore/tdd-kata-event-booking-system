import { useEffect, useState } from 'react';
import { Ticket } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { LoadingButton } from '../components/LoadingButton';

export function SplashScreen() {
  const { restoreFailed, retryRestore } = useAuth();
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 8000);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 text-center">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-ink-900 text-marigold-400 animate-pulse">
          <Ticket className="h-6 w-6" aria-hidden="true" />
        </span>
        <span className="font-display text-3xl font-extrabold tracking-tight text-ink-900">
          Encore
        </span>
      </div>

      {(slow || restoreFailed) && (
        <div className="mt-6 space-y-3">
          <p className="text-sm text-ink-500">
            {restoreFailed ? "Couldn't reach the server." : 'Still trying…'}
          </p>
          <LoadingButton variant="secondary" onClick={retryRestore}>
            Retry
          </LoadingButton>
        </div>
      )}
    </div>
  );
}
