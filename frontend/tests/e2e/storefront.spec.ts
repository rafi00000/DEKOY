import { expect, test } from "@playwright/test";

const VIEWPORTS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440];

test.describe("DEKOY Storefront & Admin Security", () => {
  test("zero horizontal overflow across all required viewports", async ({ page }) => {
    for (const width of VIEWPORTS) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/", { waitUntil: "networkidle" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Horizontal overflow detected at ${width}px`).toBe(false);
    }
  });

  test("shop filtering, PDP variant add-to-bag, cart persistence, and guest COD checkout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/shop", { waitUntil: "networkidle" });

    // Filter by size M
    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByRole("button", { name: "M", exact: true }).first().click();
    await page.getByRole("button", { name: /Show \d+/ }).click();

    // Open first product
    await page.locator("article a").first().click();
    await page.waitForURL(/\/products\//);

    // Add to bag
    await page.getByRole("button", { name: /Add to Bag/i }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();

    // Reload and verify cart persists in localStorage
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByLabel(/Shopping bag \(1 items\)/i)).toBeVisible();

    // Proceed to guest checkout
    await page.goto("/checkout", { waitUntil: "networkidle" });
    await page.getByLabel(/Full Name/i).fill("Test Shopper");
    await page.getByLabel(/Phone Number/i).fill("01799-093453");
    await page.getByLabel(/Delivery Address/i).fill("House 12, Road 4, Banani");
    await page.getByRole("button", { name: /Place COD Order/i }).click();

    await page.waitForURL(/\/orders\/DKY-/);
    await expect(page.getByText(/Order Received/i)).toBeVisible();
  });

  test("protects admin routes and APIs from unauthenticated access", async ({
    page,
    request,
  }) => {
    await page.goto("/admin/hero");
    await page.waitForURL(/\/admin\/login/);

    const apiRes = await request.get("/api/admin/hero/slides");
    expect(apiRes.status()).toBe(401);
  });
});
