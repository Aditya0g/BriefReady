import { NextRequest, NextResponse } from "next/server";
import { BriefSchema } from "@/lib/types";
import { dbListBriefs, dbUpsertBrief } from "@/lib/serverDb";
import { verifyQuotes } from "@/lib/quoteVerifier";
import { runMeaningCheck, reconcileConflicts } from "@/lib/meaningCheck";

export async function GET() {
  const briefs = dbListBriefs();
  return NextResponse.json({ briefs });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = BriefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid brief payload." },
      { status: 400 }
    );
  }

  const incoming = parsed.data;
  const fullSource = [
    incoming.sourceMessage,
    ...incoming.replies.map((r) => r.text),
  ].join("\n");

  const stage1 = verifyQuotes(incoming.items, fullSource);
  const stage2 = runMeaningCheck(stage1, incoming.sourceMessage, incoming.conflicts);
  const reconciledConflicts = reconcileConflicts(
    stage2.items,
    incoming.sourceMessage,
    incoming.replies.map((r) => r.text).join("\n"),
    stage2.conflicts
  );

  const saved = dbUpsertBrief({
    ...incoming,
    items: stage2.items,
    conflicts: reconciledConflicts,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({ brief: saved }, { status: 201 });
}
