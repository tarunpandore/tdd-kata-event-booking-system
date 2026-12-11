import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { AppShell } from '../components/AppShell';
import { EmptyState } from '../components/EmptyState';

export function NotFoundPage() {
  const { user } = useAuth();
  const target = user?.role === 'admin' ? '/admin/events' : '/';
  const label = user?.role === 'admin' ? 'Back to Manage events' : 'Back to events';

  const content = (
    <div className="mx-auto max-w-md py-12">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you're looking for doesn't exist or may have moved."
        action={
          <Link
            to={target}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[14px] bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {label}
          </Link>
        }
      />
    </div>
  );

  return user ? <AppShell>{content}</AppShell> : <div className="min-h-screen bg-paper px-4">{content}</div>;
}
