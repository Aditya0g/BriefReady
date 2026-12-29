import { NextRequest, NextResponse } from "next/server";
import { BriefSchema } from "@/lib/types";
import { dbDeleteBrief, dbGetBrief, dbUpsertBrief } from "@/lib/serverDb";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const brief = dbGetBrief(id);
  if (!brief) {
    return NextResponse.json({ error: "Brief not found." }, { status: 404 });
  }
  return NextResponse.json({ brief });
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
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

  const saved = dbUpsertBrief({
    ...parsed.data,
    id,
    updatedAt: new Date().toISOString(),
  });

  return NextResponse.json({ brief: saved });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = dbDeleteBrief(id);
  if (!removed) {
    return NextResponse.json({ error: "Brief not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, id });
}
