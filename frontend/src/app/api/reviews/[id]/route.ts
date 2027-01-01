import { NextResponse } from "next/server";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isBackendApiConfigured()) return NextResponse.json({ message: "Reviews unavailable." }, { status: 503 });
  try {
    const response = await fetch(`${getBackendApiUrl()}/products/${encodeURIComponent(id)}/reviews`, { cache:"no-store" });
    return NextResponse.json(await response.json(), { status:response.status });
  } catch {
    return NextResponse.json({ message: "Reviews unavailable." }, { status: 502 });
  }
}
