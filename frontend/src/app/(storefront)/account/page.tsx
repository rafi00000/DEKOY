import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  MapPin,
  Package,
  Truck,
  User,
} from "lucide-react";
import { getCurrentCustomerServer } from "@/lib/customerAuth";
import { CustomerWelcomeBanner } from "@/components/motion/CustomerWelcomeBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";

export const dynamic = "force-dynamic";

const FRIENDLY_STATUS: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  packed: "Packed",
  processing: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  delivery_failed: "Delivery Failed",
  returning_to_origin: "Return in Progress",
  returned_to_origin: "Returned",
  partially_returned: "Partially Returned",
  returned: "Returned",
};

export default async function AccountOverviewPage() {
  const session = await getCurrentCustomerServer();
  if (!session) redirect("/login?next=/account");

  const { customer, overview } = session;
  const firstName = customer.fullName.split(" ")[0] || customer.fullName;
  const defaultAddress =
    customer.addresses.find((a) => a.isDefault) || customer.addresses[0] || null;

  return (
    <div className="space-y-6">
      {/* Subtle Personalized Customer Welcome Banner (250-350ms fade-up) */}
      <CustomerWelcomeBanner className="rounded-2xl border border-line bg-surface p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="eyebrow eyebrow-tick mb-1.5">My Account</p>
            <h1 className="section-heading text-2xl sm:text-3xl">
              Welcome back, {firstName}.
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Manage your orders, saved delivery addresses, wishlist, and account security.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button href="/shop" variant="brand" size="pill-sm">
              Shop Collection
              <ArrowRight className="size-3.5" />
            </Button>
            <Button href="/track" variant="brand-outline" size="pill-sm">
              <Truck className="size-3.5" />
              Track Order
            </Button>
          </div>
        </div>

        {!customer.emailVerified && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-bottle/25 bg-sage/30 px-4 py-2.5 text-xs text-forest">
            <span>
              Your email address (<strong>{customer.email}</strong>) is not verified yet.
            </span>
            <Link
              href="/account/security"
              className="font-semibold text-bottle underline"
            >
              Verify in Account Security →
            </Link>
          </div>
        )}
      </CustomerWelcomeBanner>

      {/* Live Metrics */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Total Orders</span>
            <Package className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-bold text-charcoal">{overview.totalOrders}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Active Orders</span>
            <Truck className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-bold text-charcoal">{overview.activeOrders}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Delivered</span>
            <CheckCircle2 className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-bold text-charcoal">{overview.deliveredOrders}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Wishlist</span>
            <Heart className="size-4 text-bottle" />
          </div>
          <p className="mt-2 text-2xl font-bold text-charcoal">{overview.wishlistCount}</p>
        </div>
      </div>

      {/* Recent Orders + Default Address */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="section-heading text-lg">Recent Orders</h2>
            <Link
              href="/account/orders"
              className="text-xs font-semibold text-bottle hover:underline"
            >
              View All Orders →
            </Link>
          </div>

          {overview.recentOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-ivory p-6 text-center">
              <p className="text-sm font-semibold text-charcoal">No orders yet</p>
              <p className="mt-1 text-xs text-ink-muted">
                When you place an order or link a previous order, it will appear here.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button href="/shop" variant="brand" size="pill-sm">
                  Start Shopping
                </Button>
                <Button href="/account/orders" variant="brand-outline" size="pill-sm">
                  Link Previous Order
                </Button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {overview.recentOrders.map((order) => (
                <li
                  key={order.orderNumber}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div>
                    <Link
                      href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                      className="font-mono text-sm font-bold text-forest hover:text-bottle hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      {new Date(order.createdAt).toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        timeZone: "Asia/Dhaka",
                      })}{" "}
                      · {order.items.reduce((s, i) => s + i.quantity, 0)} item(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant={order.status === "delivered" ? "default" : "sage"}>
                      {FRIENDLY_STATUS[order.status] || order.status}
                    </Badge>
                    <span className="text-sm font-semibold text-charcoal">
                      {formatMoney(order.totalMinor)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Default Address & Quick Profile */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-charcoal">
                <MapPin className="size-4 text-bottle" />
                Default Delivery Address
              </h2>
              <Link
                href="/account/addresses"
                className="text-xs font-semibold text-bottle hover:underline"
              >
                Manage
              </Link>
            </div>
            {defaultAddress ? (
              <div className="space-y-1 text-xs text-ink-muted">
                <p className="font-semibold text-charcoal">
                  {defaultAddress.label} · {defaultAddress.recipientName}
                </p>
                <p>{defaultAddress.phone}</p>
                <p>
                  {defaultAddress.addressLine1}, {defaultAddress.area},{" "}
                  {defaultAddress.district}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs text-ink-muted">
                <p>No saved delivery address yet. Add one for faster checkout.</p>
                <Button href="/account/addresses" variant="brand-outline" size="pill-sm">
                  Add Address
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-charcoal">
                <User className="size-4 text-bottle" />
                Profile Details
              </h2>
              <Link
                href="/account/profile"
                className="text-xs font-semibold text-bottle hover:underline"
              >
                Edit Profile
              </Link>
            </div>
            <div className="space-y-1 text-xs text-ink-muted">
              <p className="font-semibold text-charcoal">{customer.fullName}</p>
              <p>{customer.email}</p>
              <p>{customer.phone}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
