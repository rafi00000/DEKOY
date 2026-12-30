import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const {
  computeFinancialSummary,
  computeShareholderExpenseSummary,
  resolveDateRange,
  validateActiveOwnershipTotal,
} = require(path.resolve(__dirname, "../../../backend/src/financeEngine.js"));

describe("Shareholder Ownership Validation & Expense Attribution", () => {
  it("enforces that active shareholder ownership equals 100%", () => {
    const fourEqual = [
      { id: "1", name: "Partner A", ownershipPercent: 25, status: "active" },
      { id: "2", name: "Partner B", ownershipPercent: 25, status: "active" },
      { id: "3", name: "Partner C", ownershipPercent: 25, status: "active" },
      { id: "4", name: "Partner D", ownershipPercent: 25, status: "active" },
    ];
    expect(validateActiveOwnershipTotal(fourEqual).valid).toBe(true);

    // Inactive shareholder does not count toward active 100%
    const withArchived = [
      ...fourEqual,
      { id: "5", name: "Former Partner", ownershipPercent: 0, status: "inactive" },
    ];
    expect(validateActiveOwnershipTotal(withArchived).valid).toBe(true);

    // Invalid totals rejected
    const under = [
      { id: "1", ownershipPercent: 40, status: "active" },
      { id: "2", ownershipPercent: 50, status: "active" },
    ];
    expect(validateActiveOwnershipTotal(under).valid).toBe(false);
    expect(validateActiveOwnershipTotal(under).totalPercent).toBe(90);

    const over = [
      { id: "1", ownershipPercent: 60, status: "active" },
      { id: "2", ownershipPercent: 50, status: "active" },
    ];
    expect(validateActiveOwnershipTotal(over).valid).toBe(false);

    // Zero active rejected
    expect(
      validateActiveOwnershipTotal([{ id: "1", ownershipPercent: 0, status: "inactive" }]).valid
    ).toBe(false);
  });

  it("computes personal vs business funding, equal benchmark, differences & preserves archived shareholder history", () => {
    const shareholders = [
      { id: "sh1", name: "Rafi", ownershipPercent: 25, status: "active" },
      { id: "sh2", name: "Tanvir", ownershipPercent: 25, status: "active" },
      { id: "sh3", name: "Nabil", ownershipPercent: 25, status: "active" },
      { id: "sh4", name: "Siam", ownershipPercent: 25, status: "active" },
    ];

    const entries = [
      // Rafi pays ৳4,000 Meta Ads personally
      {
        entryType: "operating_expense",
        category: "Marketing & Advertising",
        amountMinor: 400000,
        paidByShareholderId: "sh1",
        paidByShareholderName: "Rafi",
        fundingSource: "personal_fund",
        isDeleted: false,
      },
      // Tanvir pays ৳2,000 Packaging personally
      {
        entryType: "operating_expense",
        category: "Packaging",
        amountMinor: 200000,
        paidByShareholderId: "sh2",
        paidByShareholderName: "Tanvir",
        fundingSource: "personal_fund",
        isDeleted: false,
      },
      // Nabil pays ৳3,000 Courier from Business Fund
      {
        entryType: "operating_expense",
        category: "Courier & Delivery",
        amountMinor: 300000,
        paidByShareholderId: "sh3",
        paidByShareholderName: "Nabil",
        fundingSource: "business_fund",
        isDeleted: false,
      },
      // Archived shareholder's historical entry still preserved!
      {
        entryType: "inventory_purchase",
        category: "Inventory Restock",
        amountMinor: 200000,
        paidByShareholderId: "sh_old",
        paidByShareholderName: "Former Partner",
        fundingSource: "personal_fund",
        isDeleted: false,
      },
      // Soft-deleted entry ignored
      {
        entryType: "operating_expense",
        category: "Rent",
        amountMinor: 999900,
        paidByShareholderId: "sh4",
        paidByShareholderName: "Siam",
        fundingSource: "personal_fund",
        isDeleted: true,
      },
    ];

    const res = computeShareholderExpenseSummary(shareholders, entries);

    expect(res.totalExpensesMinor).toBe(1100000); // 4000 + 2000 + 3000 + 2000
    expect(res.operatingExpensesMinor).toBe(900000);
    expect(res.inventoryPurchasesMinor).toBe(200000);
    expect(res.personalFundedMinor).toBe(800000); // 4000 + 2000 + 2000
    expect(res.businessFundedMinor).toBe(300000);
    expect(res.activeShareholderCount).toBe(4);
    expect(res.equalPersonalBenchmarkMinor).toBe(200000); // ৳8,000 / 4 = ৳2,000

    const rafi = res.shareholders.find((s: { shareholderId: string }) => s.shareholderId === "sh1");
    expect(rafi.personalFundedMinor).toBe(400000);
    expect(rafi.personalSharePct).toBe(50);
    expect(rafi.differenceFromEqualMinor).toBe(200000); // +৳2,000 vs equal benchmark
    expect(rafi.ownershipPercent).toBe(25); // Ownership never auto-mutates!

    const siam = res.shareholders.find((s: { shareholderId: string }) => s.shareholderId === "sh4");
    expect(siam.personalFundedMinor).toBe(0);
    expect(siam.differenceFromEqualMinor).toBe(-200000); // -৳2,000 vs equal benchmark

    const archived = res.shareholders.find(
      (s: { shareholderId: string }) => s.shareholderId === "sh_old"
    );
    expect(archived).toBeDefined();
    expect(archived.name).toBe("Former Partner");
    expect(archived.personalFundedMinor).toBe(200000);

    // Verify P&L never treats personal shareholder funding as sales revenue
    // and never double-counts inventory purchases as operating expenses
    const pnl = computeFinancialSummary([], entries);
    expect(pnl.netSalesRevenueMinor).toBe(0);
    expect(pnl.otherIncomeMinor).toBe(0);
    expect(pnl.operatingExpensesMinor).toBe(900000); // Only operating_expense!
    expect(pnl.inventoryPurchasesMinor).toBe(200000);
    expect(pnl.netProfitMinor).toBe(-900000);
  });

  it("supports All Time date range preset", () => {
    const range = resolveDateRange({ preset: "all" });
    expect(range.preset).toBe("all");
    expect(range.isAllTime).toBe(true);
    expect(range.startUtc.getTime()).toBe(0);
  });
});
