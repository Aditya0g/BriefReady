"use client";

import React from "react";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function Input({ className = "", ...props }, ref) {
  return (
    <input
      ref={ref}
      className={`w-full min-h-[44px] px-3.5 rounded-[12px] bg-[var(--surface)] text-[var(--label)] placeholder:text-[var(--label-3)] border border-[var(--separator-strong)] text-[15px] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:border-[var(--accent)] disabled:opacity-50 ${className}`}
      {...props}
    />
  );
});

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className = "", ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={`w-full px-3.5 py-3 rounded-[12px] bg-[var(--surface)] text-[var(--label)] placeholder:text-[var(--label-3)] border border-[var(--separator-strong)] text-[15px] leading-relaxed transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:border-[var(--accent)] disabled:opacity-50 resize-y ${className}`}
      {...props}
    />
  );
});
