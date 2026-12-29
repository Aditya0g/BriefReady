"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { session, authReady } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (authReady && !session) {
      router.replace("/signin");
    }
  }, [authReady, session, router]);

  if (!authReady || !session) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)]">
        <div className="flex items-center gap-2.5 text-[15px]">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading workspace…</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
