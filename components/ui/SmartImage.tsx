"use client";

import React, { useState } from "react";
import { ImageOff, User } from "lucide-react";

interface SmartImageProps {
  src: string;
  alt: string;
  className?: string;
  avatar?: boolean;
}

export function SmartImage({
  src,
  alt,
  className = "",
  avatar = false,
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-[var(--surface-elevated)] border border-[var(--separator)] text-[var(--label-3)] ${className}`}
      >
        {avatar ? (
          <User className="w-4 h-4" aria-hidden="true" />
        ) : (
          <ImageOff className="w-5 h-5" aria-hidden="true" />
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
