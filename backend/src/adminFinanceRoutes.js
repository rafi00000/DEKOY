const express = require("express");
const mongoose = require("mongoose");
const { z } = require("zod");
const { AuditLog, Counter, FinancialEntry, Order, Shareholder } = require("./models");
const {
  computeFinancialSummary,
  computeShareholderExpenseSummary,
  buildFinancialTrend,
  dhakaStartOfDayUtc,
  financialPeriodFilters,
  measureOrderSale,
  measureProductSales,
  profitStatementRows,
  RECOGNIZED_STATUSES,
  resolveDateRange,
  validDateKey,
  validateActiveOwnershipTotal,
} = require("./financeEngine");

const router = express.Router();
const route = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const EXPENSE_CATEGORIES = [
  "Marketing & Advertising",
  "Packaging",
  "Courier & Delivery",
  "Payment Processing Fees",
  "Salaries",
  "Rent",
  "Utilities",
  "Website & Software",
  "Photography & Content Creation",
  "Other Operating Expenses",
];

const transactionDateSchema = z.string().datetime().or(z.string().refine(validDateKey));
const parseTransactionDate = (value) => validDateKey(value) ? dhakaStartOfDayUtc(value) : new Date(value);

function toShareholderDto(doc, expenseCount = 0) {
  return {
    id: doc._id.toString(),
    name: doc.name,
    ownershipPercent: Number(doc.ownershipPercent || 0),
    notes: doc.notes || "",
    status: doc.status || "active",
    archivedAt: doc.archivedAt || null,
    expenseCount,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const entrySchema = z.object({
  entryType: z.enum(["other_income", "operating_expense", "inventory_purchase"]),
  title: z.string().trim().max(160).optional().default(""),
  category: z.string().trim().min(2).max(100),
  amountMinor: z.number().int().min(1),
  transactionDate: transactionDateSchema,
  paymentMethod: z.string().trim().max(40).default("cash"),
  paidByShareholderId: z.string().trim().nullable().optional(),
  fundingSource: z.enum(["business_fund", "personal_fund"]).optional().default("business_fund"),
  description: z.string().trim().max(500).optional().default(""),
  attachmentUrl: z.string().trim().max(400).optional().default(""),
  referenceNumber: z.string().trim().max(100).optional().default(""),
});

router.get(
  "/finance/entries",
  route(async (req, res) => {
    const {
      entryType,
      category,
      shareholderId,
      fundingSource,
      q = "",
      preset = "30d",
      from,
      to,
      page = "1",
      limit = "25",
    } = req.query;

    const range = resolveDateRange({
      preset: String(preset),
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
    });

    const period = financialPeriodFilters(range);
    const filter = { ...period.entries };
    if (entryType) {
      const types = String(entryType).split(",").filter(Boolean);
      filter.entryType = types.length > 1 ? { $in: types } : types[0];
    }
    if (category) filter.category = String(category);
    if (fundingSource && (fundingSource === "personal_fund" || fundingSource === "business_fund")) {
      filter.fundingSource = String(fundingSource);
    }
    if (shareholderId && mongoose.Types.ObjectId.isValid(String(shareholderId))) {
      filter.paidByShareholderId = new mongoose.Types.ObjectId(String(shareholderId));
    }
    const search = String(q).trim();
    const rx = search ? new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
    if (rx) {
      filter.$or = [
        { title: rx },
        { description: rx },
        { category: rx },
        { referenceNumber: rx },
        { paidByShareholderName: rx },
      ];
    }

    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 25));
    const safePage = Math.max(1, Number(page) || 1);

    const isIncomeLedger = entryType === "sales_income,other_income";
    const includeOrderSales = isIncomeLedger && (!category || category === "Order Sales") && !filter.fundingSource && !filter.paidByShareholderId;
    const ledgerQuery = FinancialEntry.find(isIncomeLedger ? { ...filter, entryType: "other_income" } : filter)
      .sort({ transactionDate: -1, createdAt: -1, _id: -1 });
    if (!isIncomeLedger) ledgerQuery.skip((safePage - 1) * safeLimit).limit(safeLimit);
    const [ledger, orders, entryTotals] = await Promise.all([
      ledgerQuery.lean(),
      includeOrderSales
        ? Order.find({ ...period.orders, status: { $in: RECOGNIZED_STATUSES } })
          .select("orderNumber status customer.fullName paymentMethod subtotalMinor discountMinor shippingMinor refundMinor createdAt")
          .sort({ createdAt: -1, _id: -1 }).lean()
        : [],
      isIncomeLedger ? [] : FinancialEntry.aggregate([
        { $match: filter },
        { $group: {
          _id: { entryType: "$entryType", fundingSource: "$fundingSource", category: "$category" },
          amountMinor: { $sum: "$amountMinor" },
          count: { $sum: 1 },
        } },
      ]),
    ]);
    const visibleOrders = orders.filter((order) => !rx ||
      rx.test(`Order ${order.orderNumber} ${order.customer?.fullName || ""} Order Sales`));
    const salesEntries = visibleOrders.map((order) => ({
      _id: order._id,
      entryType: "sales_income",
      title: `Order ${order.orderNumber}`,
      category: "Order Sales",
      transactionDate: order.createdAt,
      paymentMethod: order.paymentMethod,
      referenceNumber: order.orderNumber,
      description: `Delivered order ${order.orderNumber}`,
      sourceOrderId: order._id,
      amountMinor: measureOrderSale(order).orderSalesMinor,
    }));
    const total = isIncomeLedger
      ? ledger.length + salesEntries.length
      : entryTotals.reduce((sum, row) => sum + row.count, 0);
    const list = isIncomeLedger
      ? [...ledger, ...salesEntries]
        .sort((a, b) => b.transactionDate - a.transactionDate)
        .slice((safePage - 1) * safeLimit, safePage * safeLimit)
      : ledger;
    const totalsRows = isIncomeLedger ? ledger : entryTotals.map((row) => ({
      ...row._id, amountMinor: row.amountMinor,
    }));
    const summary = computeFinancialSummary(visibleOrders, totalsRows);
    const byCategory = new Map();
    for (const row of totalsRows) {
      if (!["operating_expense", "inventory_purchase"].includes(row.entryType)) continue;
      const category = row.category || "Uncategorized";
      byCategory.set(category, (byCategory.get(category) || 0) + row.amountMinor);
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({
      range: { preset: range.preset, from: range.fromKey, to: range.toKey },
      expenseCategories: EXPENSE_CATEGORIES,
      total,
      page: safePage,
      limit: safeLimit,
      categoryBreakdown: [...byCategory].map(([category, amountMinor]) => ({ category, amountMinor }))
        .sort((a, b) => b.amountMinor - a.amountMinor),
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      totals: {
        salesMinor: summary.orderSalesMinor,
        otherIncomeMinor: summary.otherIncomeMinor,
        incomeMinor: summary.totalRecognizedRevenueMinor,
        expensesMinor: summary.operatingExpensesMinor + summary.inventoryPurchasesMinor,
        personalMinor: totalsRows.reduce((sum, entry) => sum + (entry.fundingSource === "personal_fund" ? entry.amountMinor : 0), 0),
      },
      entries: list.map((e) => ({
        ...e,
        id: e._id.toString(),
        paidByShareholderId: e.paidByShareholderId ? e.paidByShareholderId.toString() : null,
      })),
    });
  })
);

router.post(
  "/finance/entries",
  route(async (req, res) => {
    const parsed = entrySchema.extend({ requestId: z.string().regex(/^[a-f0-9]{24}$/).optional() }).safeParse(req.body);
    if (!parsed.success) {
      return res
        .status(400)
        .json({ message: "Invalid financial entry", errors: parsed.error.flatten().fieldErrors });
    }

    const data = { ...parsed.data };
    if (data.fundingSource === "personal_fund" && (!data.paidByShareholderId || data.entryType === "other_income")) {
      return res.status(400).json({ message: "Choose a shareholder for a personally funded expense." });
    }
    let shareholderObjectId = null;
    let shareholderNameSnapshot = "";

    if (data.paidByShareholderId) {
      if (!mongoose.Types.ObjectId.isValid(data.paidByShareholderId)) {
        return res.status(400).json({ message: "Invalid shareholder selected" });
      }
      const sh = await Shareholder.findById(data.paidByShareholderId).lean();
      if (!sh || sh.status !== "active") {
        return res
          .status(400)
          .json({ message: "Selected shareholder must be an active shareholder." });
      }
      shareholderObjectId = sh._id;
      shareholderNameSnapshot = sh.name;
    }

    const actorEmail = req.admin?.email || "admin";
    const record = {
      ...(data.requestId ? { _id: data.requestId } : {}),
      entryType: data.entryType,
      title: data.title || data.category,
      category: data.category,
      amountMinor: data.amountMinor,
      transactionDate: parseTransactionDate(data.transactionDate),
      paymentMethod: data.paymentMethod,
      paidByShareholderId: shareholderObjectId,
      paidByShareholderName: shareholderNameSnapshot,
      fundingSource: data.fundingSource || "business_fund",
      description: data.description,
      attachmentUrl: data.attachmentUrl,
      referenceNumber: data.referenceNumber,
      createdBy: actorEmail,
      auditHistory: [{ action: "create", actorEmail, note: "Manual entry created" }],
    };
    let created;
    try {
      created = await FinancialEntry.create(record);
    } catch (error) {
      if (error.code !== 11000 || !data.requestId) throw error;
      const existing = await FinancialEntry.findById(data.requestId).lean();
      const sameRequest = existing && !existing.isDeleted && !existing.sourceOrderId
        && ["createdBy", "entryType", "title", "category", "amountMinor", "paymentMethod",
          "fundingSource", "description", "attachmentUrl", "referenceNumber"].every(key => existing[key] === record[key])
        && String(existing.paidByShareholderId ?? "") === String(record.paidByShareholderId ?? "")
        && existing.transactionDate.getTime() === record.transactionDate.getTime();
      if (!sameRequest) return res.status(409).json({ message: "This transaction request was already used." });
      return res.json({ ...existing, id: existing._id.toString() });
    }

    await AuditLog.create({
      entityType: "finance",
      entityId: created._id.toString(),
      action: "create",
      actorId: req.admin?.sub || "",
      actorEmail,
      summary: `${created.entryType}: ${created.title || created.category} (${created.amountMinor} minor${
        shareholderNameSnapshot ? `, paid by ${shareholderNameSnapshot} via ${created.fundingSource}` : ""
      })`,
      after: {
        amountMinor: created.amountMinor,
        category: created.category,
        paidByShareholderName: shareholderNameSnapshot,
        fundingSource: created.fundingSource,
      },
    }).catch(() => {});

    res.status(201).json({
      ...created.toObject(),
      id: created._id.toString(),
      paidByShareholderId: created.paidByShareholderId
        ? created.paidByShareholderId.toString()
        : null,
    });
  })
);

router.patch(
  "/finance/entries/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid entry id" });
    }
    const existing = await FinancialEntry.findOne({ _id: req.params.id, isDeleted: { $ne: true } });
    if (!existing) return res.status(404).json({ message: "Entry not found" });
    if (existing.sourceOrderId || existing.entryType === "sales_income") {
      return res.status(400).json({
        message: "Order-derived sales income cannot be manually edited; update the order instead.",
      });
    }

    const parsed = entrySchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid update" });

    const before = {
      title: existing.title,
      amountMinor: existing.amountMinor,
      category: existing.category,
      fundingSource: existing.fundingSource,
      paidByShareholderId: existing.paidByShareholderId,
      paidByShareholderName: existing.paidByShareholderName,
    };

    // Zod applies defaults inside partial schemas. Keep omitted fields intact.
    const update = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => Object.hasOwn(req.body, key)));
    const funding = update.fundingSource ?? existing.fundingSource;
    const payer = update.paidByShareholderId === undefined ? existing.paidByShareholderId : update.paidByShareholderId;
    if (funding === "personal_fund" && (!payer || (update.entryType ?? existing.entryType) === "other_income")) {
      return res.status(400).json({ message: "Choose a shareholder for a personally funded expense." });
    }
    if (update.paidByShareholderId !== undefined) {
      if (!update.paidByShareholderId) {
        existing.paidByShareholderId = null;
        existing.paidByShareholderName = "";
      } else {
        if (!mongoose.Types.ObjectId.isValid(update.paidByShareholderId)) {
          return res.status(400).json({ message: "Invalid shareholder selected" });
        }
        const sh = await Shareholder.findById(update.paidByShareholderId).lean();
        if (!sh) return res.status(404).json({ message: "Shareholder not found" });
        // Allow keeping the same archived shareholder if unchanged; otherwise require active
        if (
          sh.status !== "active" &&
          String(existing.paidByShareholderId || "") !== String(sh._id)
        ) {
          return res
            .status(400)
            .json({ message: "Cannot reassign expense to an inactive shareholder." });
        }
        if (String(existing.paidByShareholderId || "") !== String(sh._id)) {
          existing.paidByShareholderId = sh._id;
          existing.paidByShareholderName = sh.name;
        }
      }
      delete update.paidByShareholderId;
    }

    Object.assign(existing, {
      ...update,
      ...(update.transactionDate ? { transactionDate: parseTransactionDate(update.transactionDate) } : {}),
    });

    const actorEmail = req.admin?.email || "admin";
    existing.auditHistory.push({
      action: "update",
      actorEmail,
      note: "Updated financial entry",
    });
    await existing.save();

    await AuditLog.create({
      entityType: "finance",
      entityId: existing._id.toString(),
      action: "update",
      actorId: req.admin?.sub || "",
      actorEmail,
      summary: `Updated ${existing.entryType} (${existing.title || existing.category})`,
      before,
      after: {
        title: existing.title,
        amountMinor: existing.amountMinor,
        category: existing.category,
        fundingSource: existing.fundingSource,
        paidByShareholderId: existing.paidByShareholderId,
        paidByShareholderName: existing.paidByShareholderName,
      },
    }).catch(() => {});

    res.json({
      ...existing.toObject(),
      id: existing._id.toString(),
      paidByShareholderId: existing.paidByShareholderId
        ? existing.paidByShareholderId.toString()
        : null,
    });
  })
);

router.delete(
  "/finance/entries/:id",
  route(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid entry id" });
    }
    const existing = await FinancialEntry.findById(req.params.id).lean();
    if (!existing) return res.status(404).json({ message: "Entry not found" });
    if (existing.sourceOrderId || existing.entryType === "sales_income") {
      return res.status(400).json({
        message: "Order-derived income entries cannot be deleted manually.",
      });
    }

    // Soft-delete / reversal: preserve historical financial audit trail
    const actorEmail = req.admin?.email || "admin";
    const result = await FinancialEntry.updateOne(
      { _id: existing._id, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: new Date() },
        $push: { auditHistory: { action: "soft_delete", actorEmail, note: "Archived/reversed by admin" } } }
    );
    if (!result.modifiedCount) return res.json({ ok: true, softDeleted: true });

    await AuditLog.create({
      entityType: "finance",
      entityId: existing._id.toString(),
      action: "soft_delete",
      actorId: req.admin?.sub || "",
      actorEmail,
      summary: `Archived financial entry ${existing.title || existing.category} (${existing.amountMinor} minor)`,
    }).catch(() => {});

    res.json({ ok: true, softDeleted: true });
  })
);

// ---------- Shareholder Management CRUD & Summary ----------
const rebalanceItemSchema = z.object({
  id: z.string().min(1),
  ownershipPercent: z.number().min(0).max(100),
});

const shareholderCreateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  ownershipPercent: z.number().min(0).max(100),
  notes: z.string().trim().max(500).optional().default(""),
  status: z.enum(["active", "inactive"]).optional().default("active"),
  ownershipRebalance: z.array(rebalanceItemSchema).optional(),
});

const shareholderUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  ownershipPercent: z.number().min(0).max(100).optional(),
  notes: z.string().trim().max(500).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  ownershipRebalance: z.array(rebalanceItemSchema).optional(),
});

router.get(
  "/finance/shareholders",
  route(async (_req, res) => {
    const [shareholders, countAgg] = await Promise.all([
      Shareholder.find({}).sort({ status: 1, createdAt: 1 }).lean(),
      FinancialEntry.aggregate([
        { $match: { paidByShareholderId: { $exists: true, $ne: null } } },
        { $group: { _id: "$paidByShareholderId", count: { $sum: 1 } } },
      ]),
    ]);
    const counts = new Map(countAgg.map((r) => [String(r._id), r.count]));
    const ownershipCheck = validateActiveOwnershipTotal(shareholders);

    res.setHeader("Cache-Control", "no-store");
    res.json({
      shareholders: shareholders.map((s) =>
        toShareholderDto(s, counts.get(s._id.toString()) || 0)
      ),
      activeOwnershipTotal: ownershipCheck.totalPercent,
      ownershipValid: ownershipCheck.valid,
    });
  })
);

class OwnershipValidationError extends Error {
  constructor(result) {
    super(result.error);
    this.result = result;
  }
}

// Serialize roster mutations, including the first shareholder, across backend workers.
async function mutateOwnership(change) {
  try {
    return await mongoose.connection.transaction(async (session) => {
      await Counter.updateOne({ key: "finance_ownership" }, { $inc: { seq: 1 } }, { upsert: true, session });
      const current = await Shareholder.find({}).session(session).lean();
      const result = await change(current, session);
      if (result.error) throw new OwnershipValidationError(result);
      return result;
    });
  } catch (error) {
    if (error instanceof OwnershipValidationError) return error.result;
    throw error;
  }
}

function prepareOwnership(current, target, allocations, next) {
  const eligible = new Set(current.filter((person) => person.status === "active" && String(person._id) !== target)
    .map((person) => String(person._id)));
  const changes = new Map();
  for (const item of allocations || []) {
    if (!eligible.has(item.id) || changes.has(item.id)) return { error: "Choose each other active shareholder at most once." };
    changes.set(item.id, item.ownershipPercent);
  }
  const simulated = current.filter((person) => String(person._id) !== target).map((person) => ({
    ...person, ownershipPercent: changes.get(String(person._id)) ?? person.ownershipPercent,
  }));
  if (next) simulated.push(next);
  const check = validateActiveOwnershipTotal(simulated);
  if (!check.valid) return { error: check.message, totalPercent: check.totalPercent };
  return { changes, totalPercent: check.totalPercent };
}

async function applyOwnership(changes, session) {
  if (!changes.size) return;
  await Shareholder.bulkWrite([...changes].map(([id, ownershipPercent]) => ({
    updateOne: { filter: { _id: id }, update: { $set: { ownershipPercent } } },
  })), { session });
}

async function ownershipAudit(req, entityId, action, summary, after) {
  await AuditLog.create({
    entityType: "shareholder", entityId, action, summary, after,
    actorId: req.admin?.sub || "", actorEmail: req.admin?.email || "admin",
  }).catch(() => {});
}

function ownershipError(res, result) {
  return res.status(result.notFound ? 404 : 400).json({ message: result.error, totalPercent: result.totalPercent });
}

router.post("/finance/shareholders", route(async (req, res) => {
  const parsed = shareholderCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Invalid shareholder data" });
  const { name, ownershipPercent, notes, status, ownershipRebalance } = parsed.data;
  const next = { name, ownershipPercent: status === "active" ? ownershipPercent : 0, notes, status,
    archivedAt: status === "inactive" ? new Date() : null };
  const result = await mutateOwnership(async (current, session) => {
    const plan = prepareOwnership(current, null, ownershipRebalance, next);
    if (plan.error) return plan;
    await applyOwnership(plan.changes, session);
    const [doc] = await Shareholder.create([next], { session });
    return { shareholder: toShareholderDto(doc) };
  });
  if (result.error) return ownershipError(res, result);
  await ownershipAudit(req, result.shareholder.id, "create", `Added shareholder ${name}`, result.shareholder);
  res.status(201).json(result.shareholder);
}));

router.put("/finance/shareholders/ownership", route(async (req, res) => {
  const parsed = z.object({ allocations: z.array(rebalanceItemSchema).min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Invalid ownership allocations" });
  const result = await mutateOwnership(async (current, session) => {
    const plan = prepareOwnership(current, null, parsed.data.allocations);
    if (plan.error) return plan;
    await applyOwnership(plan.changes, session);
    return { totalPercent: plan.totalPercent };
  });
  if (result.error) return ownershipError(res, result);
  await ownershipAudit(req, "ownership-split", "rebalance", "Updated shareholder ownership", parsed.data.allocations);
  res.json({ ok: true, activeOwnershipTotal: result.totalPercent });
}));

router.patch("/finance/shareholders/:id", route(async (req, res) => {
  const id = req.params.id;
  const parsed = shareholderUpdateSchema.safeParse(req.body);
  if (!mongoose.Types.ObjectId.isValid(id) || !parsed.success) return res.status(400).json({ message: "Invalid shareholder update" });
  const result = await mutateOwnership(async (current, session) => {
    const target = current.find((person) => String(person._id) === id);
    if (!target) return { error: "Shareholder not found", notFound: true };
    const status = parsed.data.status ?? target.status;
    const next = {
      name: parsed.data.name ?? target.name, notes: parsed.data.notes ?? target.notes, status,
      ownershipPercent: status === "active" ? parsed.data.ownershipPercent ?? target.ownershipPercent : 0,
      archivedAt: status === "inactive" ? target.archivedAt || new Date() : null,
    };
    const plan = prepareOwnership(current, id, parsed.data.ownershipRebalance, next);
    if (plan.error) return plan;
    await applyOwnership(plan.changes, session);
    const doc = await Shareholder.findByIdAndUpdate(id, { $set: next }, { new: true, session, runValidators: true });
    return { shareholder: toShareholderDto(doc) };
  });
  if (result.error) return ownershipError(res, result);
  await ownershipAudit(req, id, "update", `Updated shareholder ${result.shareholder.name}`, result.shareholder);
  res.json(result.shareholder);
}));

router.delete("/finance/shareholders/:id", route(async (req, res) => {
  const id = req.params.id;
  const parsed = z.object({ ownershipRebalance: z.array(rebalanceItemSchema).optional() }).safeParse(req.body ?? {});
  if (!mongoose.Types.ObjectId.isValid(id) || !parsed.success) return res.status(400).json({ message: "Invalid shareholder removal" });
  const result = await mutateOwnership(async (current, session) => {
    const target = current.find((person) => String(person._id) === id);
    if (!target) return { error: "Shareholder not found", notFound: true };
    const plan = prepareOwnership(current, id, parsed.data.ownershipRebalance);
    if (plan.error) return plan;
    const archived = Boolean(await FinancialEntry.exists({ paidByShareholderId: target._id }).session(session));
    await applyOwnership(plan.changes, session);
    if (archived) {
      await Shareholder.updateOne({ _id: id }, { $set: { status: "inactive", ownershipPercent: 0, archivedAt: target.archivedAt || new Date() } }, { session });
    } else {
      await Shareholder.deleteOne({ _id: id }, { session });
    }
    return { archived, name: target.name };
  });
  if (result.error) return ownershipError(res, result);
  await ownershipAudit(req, id, result.archived ? "archive" : "delete", `${result.archived ? "Archived" : "Removed"} shareholder ${result.name}`);
  res.json({ ok: true, archived: result.archived });
}));

router.get(
  "/finance/shareholders/summary",
  route(async (req, res) => {
    const { preset = "30d", from, to, shareholderId, page } = req.query;
    const range = resolveDateRange({
      preset: String(preset),
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
    });

    const entryFilter = {
      isDeleted: { $ne: true },
      entryType: { $in: ["operating_expense", "inventory_purchase"] },
    };
    Object.assign(entryFilter, financialPeriodFilters(range).entries);

    const [shareholders, expenseEntries] = await Promise.all([
      Shareholder.find({}).sort({ status: 1, createdAt: 1 }).lean(),
      FinancialEntry.find(entryFilter).sort({ transactionDate: -1, createdAt: -1, _id: -1 }).lean(),
    ]);

    const summary = computeShareholderExpenseSummary(shareholders, expenseEntries);

    const historyMatches = expenseEntries.filter((entry) => entry.paidByShareholderId &&
      (!shareholderId || String(entry.paidByShareholderId) === String(shareholderId)));
    const historyPageSize = 25;
    const pageIndex = Math.max(0, (Number.parseInt(page, 10) || 1) - 1);
    const historyEntries = historyMatches
      .slice(pageIndex * historyPageSize, (pageIndex + 1) * historyPageSize)
      .map((e) => ({
        id: e._id.toString(),
        title: e.title || e.category,
        entryType: e.entryType,
        category: e.category,
        amountMinor: e.amountMinor,
        transactionDate: e.transactionDate,
        paymentMethod: e.paymentMethod,
        fundingSource: e.fundingSource || "business_fund",
        paidByShareholderId: e.paidByShareholderId ? e.paidByShareholderId.toString() : null,
        paidByShareholderName: e.paidByShareholderName || "Unassigned",
        description: e.description || "",
        referenceNumber: e.referenceNumber || "",
        attachmentUrl: e.attachmentUrl || "",
      }));

    res.setHeader("Cache-Control", "no-store");
    res.json({
      range: { preset: range.preset, from: range.fromKey, to: range.toKey },
      summary,
      history: historyEntries,
      historyTotal: historyMatches.length,
      historyPageSize,
    });
  })
);

// ---------- Profit & Loss Statement + Multi-Dimension Profitability ----------
router.get(
  "/finance/pnl",
  route(async (req, res) => {
    const { preset = "30d", from, to } = req.query;
    const range = resolveDateRange({
      preset: String(preset),
      from: from ? String(from) : undefined,
      to: to ? String(to) : undefined,
    });

    const filters = financialPeriodFilters(range);

    const [orders, entries] = await Promise.all([
      Order.find(filters.orders).sort({ createdAt: -1 }).lean(),
      FinancialEntry.find(filters.entries).lean(),
    ]);

    const summary = computeFinancialSummary(orders, entries);

    // Expense breakdown by category
    const expByCat = new Map();
    for (const e of entries) {
      if (e.entryType !== "operating_expense") continue;
      expByCat.set(e.category, (expByCat.get(e.category) || 0) + (e.amountMinor || 0));
    }

    // Profitability by Product, Variant, Category, Collection, and Order (from historical snapshots!)
    const byProduct = new Map();
    const byVariant = new Map();
    const byCategory = new Map();
    const byCollection = new Map();
    const byOrder = [];

    const accumulate = (map, key, label, qty, revenueMinor, cogsMinor, missingCostUnits) => {
      const row = map.get(key) || { key, label, units: 0, revenueMinor: 0, cogsMinor: 0, missingCostUnits: 0 };
      row.units += qty;
      row.revenueMinor += revenueMinor;
      row.cogsMinor += cogsMinor;
      row.missingCostUnits += missingCostUnits;
      map.set(key, row);
    };

    for (const o of orders) {
      const sale = measureOrderSale(o);
      if (!sale) continue;
      const orderNetSales = sale.netSalesRevenueMinor;
      const orderCogs = sale.cogsMinor;

      for (const { item, units: netQty, revenueMinor: lineRev, cogsMinor: lineCogs, missingCostUnits } of measureProductSales(o, sale)) {

        accumulate(
          byProduct,
          item.productSlug || item.productName,
          item.productName,
          netQty,
          lineRev,
          lineCogs,
          missingCostUnits
        );
        accumulate(
          byVariant,
          item.sku,
          `${item.productName} (${item.color} · ${item.size})`,
          netQty,
          lineRev,
          lineCogs,
          missingCostUnits
        );
        accumulate(
          byCategory,
          item.categorySlug || "uncategorized",
          item.categorySlug || "Uncategorized",
          netQty,
          lineRev,
          lineCogs,
          missingCostUnits
        );

        for (const colSlug of item.collectionSlugs || []) {
          accumulate(byCollection, colSlug, colSlug, netQty, lineRev, lineCogs, missingCostUnits);
        }
      }

      const grossProfitMinor = orderNetSales - orderCogs;
      const grossMarginPct =
        orderNetSales > 0 ? Number(((grossProfitMinor / orderNetSales) * 100).toFixed(2)) : 0;

      byOrder.push({
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        customerName: o.customer?.fullName || "Guest",
        netSalesMinor: orderNetSales,
        cogsMinor: orderCogs,
        missingCostUnits: sale.missingCostUnits,
        grossProfitMinor,
        grossMarginPct,
        createdAt: o.createdAt,
      });
    }

    const finalize = (map) =>
      Array.from(map.values())
        .map((r) => {
          const grossProfitMinor = r.revenueMinor - r.cogsMinor;
          const grossMarginPct =
            r.revenueMinor > 0 ? Number(((grossProfitMinor / r.revenueMinor) * 100).toFixed(2)) : 0;
          return { ...r, grossProfitMinor, grossMarginPct };
        })
        .sort((a, b) => Number(a.missingCostUnits > 0) - Number(b.missingCostUnits > 0) || b.grossProfitMinor - a.grossProfitMinor);

    res.setHeader("Cache-Control", "no-store");
    res.json({
      range: { preset: range.preset, from: range.fromKey, to: range.toKey },
      summary,
      trend: buildFinancialTrend(orders, entries, range, { financialStatement: true }),
      statement: profitStatementRows(summary),
      expensesByCategory: Array.from(expByCat.entries())
        .map(([category, amountMinor]) => ({ category, amountMinor }))
        .sort((a, b) => b.amountMinor - a.amountMinor),
      profitability: {
        byProduct: finalize(byProduct),
        byVariant: finalize(byVariant),
        byCategory: finalize(byCategory),
        byCollection: finalize(byCollection),
        byOrder,
      },
    });
  })
);

module.exports = router;
