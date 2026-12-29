import { NextRequest, NextResponse } from "next/server";
import { dbListServices } from "@/lib/serverDb";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = params.get("q") ?? undefined;
  const category = params.get("category") ?? undefined;
  const maxPriceRaw = params.get("maxPrice");
  const maxDaysRaw = params.get("maxDays");
  const topRated = params.get("topRated") === "true";
  const sortRaw = params.get("sort");

  const sort =
    sortRaw === "rating" ||
    sortRaw === "price_asc" ||
    sortRaw === "price_desc" ||
    sortRaw === "delivery"
      ? sortRaw
      : "recommended";

  const services = dbListServices({
    q,
    category,
    maxPrice: maxPriceRaw ? Number(maxPriceRaw) : undefined,
    maxDays: maxDaysRaw ? Number(maxDaysRaw) : undefined,
    topRated,
    sort,
  });

  return NextResponse.json({ services });
}
