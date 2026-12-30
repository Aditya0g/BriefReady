import Link from "next/link";
import { ArrowLeft, LayoutGrid } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-20 text-center">
      <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--label-3)]">
        404
      </p>
      <h1 className="mt-2 text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
        Page not found
      </h1>
      <p className="mt-2 text-[15px] text-[var(--label-2)] max-w-[400px]">
        The page you’re looking for doesn’t exist or may have moved.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] font-medium text-[15px] hover:bg-[var(--accent-hover)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <LayoutGrid className="w-4 h-4" aria-hidden="true" />
          Go to Dashboard
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[var(--surface)] border border-[var(--separator-strong)] text-[var(--label)] font-medium text-[15px] hover:bg-[var(--surface-2)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}
