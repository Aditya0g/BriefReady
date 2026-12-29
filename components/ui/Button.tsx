"use client";

import React from "react";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "tinted" | "plain" | "destructive";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 font-medium rounded-full transition-hig select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] active:scale-[0.98]";

  const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
    sm: "min-h-[40px] sm:min-h-[36px] px-3.5 text-[13px] tracking-[-0.008em]",
    md: "min-h-[44px] px-5 text-[15px] tracking-[-0.014em]",
    lg: "min-h-[48px] px-6 text-[16px] tracking-[-0.016em]",
  };

  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary:
      "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] border border-transparent",
    secondary:
      "bg-[var(--surface)] text-[var(--label)] border border-[var(--separator-strong)] hover:bg-[var(--surface-2)]",
    tinted:
      "bg-[var(--accent-soft)] text-[var(--accent)] border border-transparent hover:opacity-90",
    plain:
      "bg-transparent text-[var(--accent)] border border-transparent hover:bg-[var(--accent-soft)]",
    destructive:
      "bg-[var(--status-review-bg)] text-[var(--status-review-fg)] border border-[var(--status-review-border)] hover:opacity-90",
  };

  return (
    <button
      type={type}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
