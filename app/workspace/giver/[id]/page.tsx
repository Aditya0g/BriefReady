import React, { Suspense } from "react";
import { redirect } from "next/navigation";

async function RedirectInner({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactNode> {
  const { id } = await params;
  redirect(`/workspace/${encodeURIComponent(id)}?role=giver`);
  return null;
}

export default function GiverWorkspaceAlias({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <RedirectInner params={params} />
    </Suspense>
  );
}
