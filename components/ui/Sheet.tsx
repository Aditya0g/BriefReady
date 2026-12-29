"use client";

import React, { useEffect, useRef } from "react";
import { X } from "lucide-react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  variant?: "modal" | "drawer" | "action";
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * High-opacity frosted modal sheet, side drawer, or mobile action sheet.
 * Uses a ref for onClose so typing/re-renders never steal focus, traps Tab focus,
 * and reliably dismisses on Escape or backdrop click.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  variant = "modal",
  children,
}: SheetProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const prevActive = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Initial focus goes to close button or first input inside dialog body
    const frame = window.requestAnimationFrame(() => {
      const container = dialogRef.current;
      if (!container) return;
      const firstInput = container.querySelector<HTMLElement>(
        'textarea:not([disabled]), input:not([disabled]), select:not([disabled])'
      );
      if (firstInput) {
        firstInput.focus();
      } else {
        closeBtnRef.current?.focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const current = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!current || current === first || !dialogRef.current.contains(current)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!current || current === last || !dialogRef.current.contains(current)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      prevActive?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const panelClass =
    variant === "drawer"
      ? "relative ml-auto h-full w-full max-w-[460px] sheet-surface rounded-l-[24px] flex flex-col overflow-hidden z-10"
      : variant === "action"
      ? "relative mt-auto mx-auto w-full max-w-[540px] max-h-[85vh] sheet-surface rounded-t-[24px] sm:rounded-[24px] sm:my-auto flex flex-col overflow-hidden z-10"
      : "relative m-auto w-[calc(100%-32px)] max-w-[580px] max-h-[90vh] sheet-surface rounded-[24px] flex flex-col overflow-hidden z-10";

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[4px] transition-hig"
        onClick={() => onCloseRef.current()}
        aria-hidden="true"
      />
      <div ref={dialogRef} className={panelClass}>
        <div className="flex items-start justify-between gap-4 px-6 py-4 sm:py-5 border-b border-[var(--separator)]">
          <div className="min-w-0">
            <h2 className="text-[19px] sm:text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
              {title}
            </h2>
            {description && (
              <p className="mt-1 text-[14px] text-[var(--label-2)] leading-snug">
                {description}
              </p>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="Close panel"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
