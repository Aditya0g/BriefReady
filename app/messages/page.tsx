import React, { Suspense } from "react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import MessagesClient from "./MessagesClient";

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1280px] mx-auto px-6 py-12 text-[var(--label-3)] text-[14px]">
          Loading…
        </div>
      }
    >
      <AuthGuard>
        <MessagesClient />
      </AuthGuard>
    </Suspense>
  );
}
