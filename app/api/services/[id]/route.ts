import { NextRequest, NextResponse } from "next/server";
import { dbGetService } from "@/lib/serverDb";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const service = dbGetService(id);
  if (!service) {
    return NextResponse.json({ error: "Service not found." }, { status: 404 });
  }
  return NextResponse.json({ service });
}
