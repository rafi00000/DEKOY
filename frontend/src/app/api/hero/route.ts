import { NextResponse } from "next/server";
import { getPublishedHeroData } from "@/services/heroService";

export const runtime = "nodejs";

export async function GET() {
  const data = await getPublishedHeroData();
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60",
    },
  });
}
