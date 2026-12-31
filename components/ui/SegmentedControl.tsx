"use client";

import React from "react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  fullWidth = false,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  fullWidth?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center p-1 rounded-full bg-[var(--surface-inset)] border border-[var(--separator)] gap-0.5 max-w-full ${
        fullWidth ? "w-full" : "flex-wrap sm:flex-nowrap"
      } ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`min-h-[40px] sm:min-h-[34px] px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap transition-hig cursor-pointer inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              fullWidth ? "flex-1" : ""
            } ${
              active
                ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[color-mix(in_srgb,var(--accent)_26%,transparent)] font-semibold"
                : "text-[var(--label-2)] hover:text-[var(--label)] border border-transparent"
            }`}
          >
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span
                className={`text-[12px] tabular-nums ${
                  active ? "text-[var(--accent)]" : "text-[var(--label-3)]"
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
