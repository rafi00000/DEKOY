import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getBackendApiUrl, isBackendApiConfigured } from "@/lib/backendApi";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  if (!isBackendApiConfigured() || !admin.backendToken) {
    return NextResponse.json(
      { message: "Backend API is not configured." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const qs = searchParams.toString();
  const res = await fetch(
    `${getBackendApiUrl()}/admin/exports/csv${qs ? `?${qs}` : ""}`,
    {
      headers: { Authorization: `Bearer ${admin.backendToken}` },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: "Export failed" }));
    return NextResponse.json(err, { status: res.status });
  }

  const csvText = await res.text();
  const disposition =
    res.headers.get("content-disposition") ??
    'attachment; filename="dekoy-export.csv"';

  return new NextResponse(csvText, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": disposition,
      "Cache-Control": "no-store",
    },
  });
}
