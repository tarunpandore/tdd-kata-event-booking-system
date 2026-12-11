import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { EmptyState } from '../components/EmptyState';

export function NotAuthorizedPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-md py-12">
        <EmptyState
          icon={ShieldAlert}
          title="Not authorized"
          description="You don't have access to this page."
          action={
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[14px] bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Back to events
            </Link>
          }
        />
      </div>
    </AppShell>
  );
}
