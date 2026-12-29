import React, { Suspense } from "react";
import SignInClient from "./SignInClient";

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)] text-[15px]">
          Loading…
        </div>
      }
    >
      <SignInClient />
    </Suspense>
  );
}
