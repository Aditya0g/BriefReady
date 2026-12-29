import React, { Suspense } from "react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import CheckoutClient from "./CheckoutClient";

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1040px] mx-auto px-6 py-12 text-[var(--label-3)] text-[14px]">
          Loading…
        </div>
      }
    >
      <AuthGuard>
        <CheckoutClient />
      </AuthGuard>
    </Suspense>
  );
}
