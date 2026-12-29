import React, { Suspense } from "react";
import SharedClient from "./SharedClient";

export default function SharedPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)] text-[15px]">
          Opening share link…
        </div>
      }
    >
      <SharedClient />
    </Suspense>
  );
}
