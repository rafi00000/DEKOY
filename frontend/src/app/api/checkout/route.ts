import { NextResponse } from "next/server";
import { getCustomerSessionToken } from "@/lib/customerAuth";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import {
  CommerceConflictError,
  CommerceUnavailableError,
  CommerceValidationError,
  MockCommerceAdapter,
} from "@/services/commerce/mockAdapter";
import { checkoutApiPayloadSchema } from "@/validations/checkout";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`checkout:${ip}`, 20, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { message: "Too many checkout attempts. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = checkoutApiPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: "Please check your delivery details.", errors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    const customerToken = await getCustomerSessionToken();
    const receipt = await MockCommerceAdapter.createOrder(parsed.data, customerToken);
    return NextResponse.json(receipt, { status: 201 });
  } catch (err) {
    if (err instanceof CommerceUnavailableError) {
      return NextResponse.json({ message: err.message }, { status: 503 });
    }
    if (err instanceof CommerceConflictError) {
      return NextResponse.json({ message: err.message }, { status: 409 });
    }
    if (err instanceof CommerceValidationError) {
      return NextResponse.json({ message: err.message }, { status: 400 });
    }
    console.error("Checkout error:", err);
    return NextResponse.json(
      { message: "Could not complete order. Please try again." },
      { status: 500 }
    );
  }
}
