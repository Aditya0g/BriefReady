import React, { Suspense } from "react";
import ServiceDetailClient from "./ServiceDetailClient";

export default function ServiceDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1200px] mx-auto px-6 py-12 text-[var(--label-3)] text-[14px]">
          Loading…
        </div>
      }
    >
      <ServiceDetailClient />
    </Suspense>
  );
}
