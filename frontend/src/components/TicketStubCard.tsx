import type { ReactNode } from 'react';

interface TicketStubCardProps {
  top: ReactNode;
  children: ReactNode;
  muted?: boolean;
  className?: string;
}

/**
 * Two-part ticket stub container: colored poster band on top, dashed perforation
 * divider with half-circle edge notches, and white card body below.
 */
export function TicketStubCard({
  top,
  children,
  muted = false,
  className = '',
}: TicketStubCardProps) {
  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-[20px] border border-line bg-card shadow-xs transition-all duration-150 ease-out ${
        muted ? 'opacity-80' : 'hover:-translate-y-0.5 hover:shadow-md'
      } ${className}`}
    >
      {top}

      {/* Perforation line with half-circle notches on left and right edges */}
      <div className="relative flex items-center bg-card">
        <span
          aria-hidden="true"
          className="absolute -left-2.5 h-5 w-5 rounded-full border border-line bg-paper"
        />
        <div className="mx-3 w-full border-t border-dashed border-line" />
        <span
          aria-hidden="true"
          className="absolute -right-2.5 h-5 w-5 rounded-full border border-line bg-paper"
        />
      </div>

      <div className="flex flex-1 flex-col p-5">{children}</div>
    </article>
  );
}
