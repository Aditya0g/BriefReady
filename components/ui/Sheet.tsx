"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  variant?: "modal" | "drawer";
  children: React.ReactNode;
}

/**
 * Liquid Glass modal sheet or side drawer (Apple HIG).
 * Supports Escape to close, backdrop click, and initial focus.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  variant = "modal",
  children,
}: SheetProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevActive = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      prevActive?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-[2px] transition-hig"
        onClick={onClose}
        aria-hidden="true"
      />
      {variant === "drawer" ? (
        <div className="relative ml-auto h-full w-full max-w-[460px] glass rounded-l-[24px] flex flex-col overflow-hidden z-10">
          <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[var(--separator)]">
            <div>
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
                {title}
              </h2>
              {description && (
                <p className="mt-1 text-[14px] text-[var(--label-2)]">
                  {description}
                </p>
              )}
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        </div>
      ) : (
        <div className="relative m-auto w-[calc(100%-32px)] max-w-[560px] max-h-[90vh] glass rounded-[24px] flex flex-col overflow-hidden z-10">
          <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[var(--separator)]">
            <div>
              <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
                {title}
              </h2>
              {description && (
                <p className="mt-1 text-[14px] text-[var(--label-2)]">
                  {description}
                </p>
              )}
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
        </div>
      )}
    </div>
  );
}
