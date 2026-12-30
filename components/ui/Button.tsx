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
    "inline-flex items-center justify-center gap-2 font-semibold rounded-full transition-hig select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] active:scale-[0.98]";

  const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
    sm: "min-h-[40px] sm:min-h-[36px] px-4 text-[13px] tracking-[-0.008em]",
    md: "min-h-[44px] px-5 text-[14.5px] tracking-[-0.012em]",
    lg: "min-h-[50px] px-6 text-[15.5px] tracking-[-0.014em]",
  };

  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary: "btn-primary hover:-translate-y-0.5",
    secondary: "btn-outline hover:-translate-y-0.5",
    tinted:
      "bg-[var(--accent-soft)] text-[var(--accent)] border border-[color-mix(in_srgb,var(--accent)_24%,transparent)] hover:opacity-90",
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
