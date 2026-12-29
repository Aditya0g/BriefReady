import React, { Suspense } from "react";
import WorkspaceClient from "./WorkspaceClient";

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)] text-[15px]">
          Loading workspace…
        </div>
      }
    >
      <WorkspaceClient />
    </Suspense>
  );
}
