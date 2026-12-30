import { describe, expect, it } from "vitest";
import { discountPercent, formatMoney } from "@/lib/money";

describe("money utilities (BDT minor units)", () => {
  it("formats whole BDT amounts without decimals", () => {
    expect(formatMoney(185000)).toBe("৳1,850");
    expect(formatMoney(245000)).toBe("৳2,450");
    expect(formatMoney(0)).toBe("৳0");
  });

  it("formats fractional paisa amounts cleanly", () => {
    expect(formatMoney(185050)).toBe("৳1,850.50");
  });

  it("computes genuine discount percentages", () => {
    expect(discountPercent(245000, 285000)).toBe(14);
    expect(discountPercent(185000, null)).toBe(0);
    expect(discountPercent(200000, 180000)).toBe(0);
  });
});
