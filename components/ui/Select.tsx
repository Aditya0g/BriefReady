"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  id?: string;
  value?: string | number | readonly string[];
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  "aria-label"?: string;
  className?: string;
  wrapperClassName?: string;
  compact?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}

function extractOptions(children: React.ReactNode): SelectOption[] {
  const result: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === "option") {
      const props = child.props as {
        value?: string | number;
        children?: React.ReactNode;
      };
      const label = React.Children.toArray(props.children)
        .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : ""))
        .join("")
        .trim();
      const val =
        props.value !== undefined ? String(props.value) : label;
      result.push({ value: val, label: label || val });
    } else if (child.props && (child.props as { children?: React.ReactNode }).children) {
      result.push(
        ...extractOptions((child.props as { children?: React.ReactNode }).children)
      );
    }
  });
  return result;
}

/**
 * Apple HIG custom popover select (drop-in replacement for native <select>).
 * Avoids macOS Chromium top-aligned Aqua caret glitches and renders a single
 * crisp Lucide chevron with pixel-perfect vertical centering.
 */
export function Select({
  id,
  value,
  onChange,
  "aria-label": ariaLabel,
  className = "",
  wrapperClassName = "",
  compact = false,
  disabled = false,
  children,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const options = useMemo(() => extractOptions(children), [children]);
  const currentValue = value !== undefined ? String(value) : "";
  const selected =
    options.find((opt) => opt.value === currentValue) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleSelect = (nextValue: string) => {
    setOpen(false);
    if (nextValue === currentValue) return;
    onChange?.({
      target: { value: nextValue },
      currentTarget: { value: nextValue },
    } as unknown as React.ChangeEvent<HTMLSelectElement>);
  };

  const buttonBase = compact
    ? "inline-flex items-center justify-between gap-1 h-[28px] px-0 bg-transparent text-[13px] font-medium text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    : "w-full inline-flex items-center justify-between gap-2.5 h-[44px] px-3.5 rounded-[14px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[14.5px] text-[var(--label)] hover:border-[var(--label-3)] cursor-pointer transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

  return (
    <div
      ref={rootRef}
      className={`relative inline-flex items-center ${wrapperClassName}`}
    >
      <button
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`${buttonBase} ${className} disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <span className="truncate text-left">{selected?.label ?? ""}</span>
        <ChevronDown
          className={`shrink-0 text-[var(--label-3)] transition-transform duration-150 ${
            compact ? "w-3.5 h-3.5" : "w-4 h-4"
          } ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 top-full mt-1.5 z-50 min-w-full w-max max-w-[320px] max-h-[260px] overflow-y-auto sheet-surface rounded-[16px] p-1.5"
        >
          {options.map((opt) => {
            const active = opt.value === currentValue;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleSelect(opt.value)}
                className={`w-full px-3 py-2 rounded-[8px] flex items-center justify-between gap-3 text-left text-[13.5px] transition-hig cursor-pointer ${
                  active
                    ? "bg-[var(--accent)]/10 text-[var(--accent)] font-medium"
                    : "text-[var(--label)] hover:bg-[var(--separator)]"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && (
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
