import express from "express";
import mongoose from "mongoose";
import Group from "../models/Group.js";
import Expense from "../models/Expense.js";
import Settlement from "../models/Settlement.js";
import Activity from "../models/Activity.js";
import auth from "../middleware/auth.js";
import asyncHandler from "../utils/asyncHandler.js";
import { calculateSettlements } from "../utils/settlements.js";

const router = express.Router();

// Every group route needs a logged-in user. The auth middleware reads the
// Bearer token and sets req.user; a missing or bad token gets 401 before
// any of these handlers run.
router.use(auth);

// Find a group that belongs to the logged-in user. A group that does not
// exist OR belongs to someone else both come back as null, and the caller
// answers 404 either way — so nobody can even learn that another user's
// group exists. A malformed id is treated the same as a missing group.
async function findOwnedGroup(req) {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  return Group.findOne({ _id: req.params.id, owner: req.user._id });
}

const CATEGORIES = ["food", "travel", "rent", "bills", "shopping", "other"];
const SPLIT_TYPES = ["equal", "percentage", "exact", "shares"];
const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

// Record one activity-feed entry. Never let feed logging break the
// actual operation, so failures are swallowed after a console note.
async function logActivity(groupId, type, message) {
  try {
    await Activity.create({ group: groupId, type, message });
  } catch (err) {
    console.error("activity log failed:", err.message);
  }
}

// Clean and check the members list from a create-group request.
// Returns { members } with trimmed names, or { error } with a message.
function validateMembers(input) {
  if (!Array.isArray(input)) {
    return { error: "Members must be a list of names." };
  }
  const members = input.map((m) => (typeof m === "string" ? m.trim() : ""));
  if (members.some((m) => !m)) {
    return { error: "Member names cannot be empty." };
  }
  if (members.length < 2 || members.length > 6) {
    return { error: "A group needs 2 to 6 members." };
  }
  // "aman" and "Aman" are the same person, so compare lowercased.
  const lowered = members.map((m) => m.toLowerCase());
  if (new Set(lowered).size !== lowered.length) {
    return { error: "Member names must be unique within the group." };
  }
  return { members };
}

// The exact member name as stored in the group, matched case-insensitively,
// or null if the name is not a member. Storing the group's own spelling
// keeps balances correct even if the client sends "aman" for "Aman".
function memberName(group, name) {
  if (typeof name !== "string") return null;
  const wanted = name.trim().toLowerCase();
  return group.members.find((m) => m.toLowerCase() === wanted) || null;
}

// Shared validation for adding (all fields required) and editing (only the
// fields actually sent are checked) an expense inside a group.
// Returns { error } or { values } with cleaned fields ready to save.
function validateExpenseInput(group, body, { requireAll }) {
  const values = {};

  if (requireAll || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim()) {
      return { error: "Description is required." };
    }
    values.description = body.description.trim();
  }

  if (requireAll || body.amount !== undefined) {
    if (
      typeof body.amount !== "number" ||
      !Number.isFinite(body.amount) ||
      body.amount <= 0
    ) {
      return { error: "Amount must be a number above 0." };
    }
    values.amount = body.amount;
  }

  if (requireAll || body.paidBy !== undefined) {
    if (typeof body.paidBy !== "string" || !body.paidBy.trim()) {
      return { error: "paidBy is required." };
    }
    const payer = memberName(group, body.paidBy);
    if (!payer) {
      return {
        error: `${body.paidBy.trim()} is not a member of this group.`,
      };
    }
    values.paidBy = payer;
  }

  if (body.sharedBy !== undefined) {
    if (
      !Array.isArray(body.sharedBy) ||
      body.sharedBy.length === 0 ||
      body.sharedBy.some((n) => typeof n !== "string" || !n.trim())
    ) {
      return { error: "sharedBy must be a list of member names." };
    }
    const sharedBy = body.sharedBy.map((n) => memberName(group, n));
    if (sharedBy.some((n) => !n)) {
      return { error: "sharedBy contains a name that is not in this group." };
    }
    // De-duplicate, keeping the group's spelling.
    values.sharedBy = [...new Set(sharedBy)];
  }

  if (body.date !== undefined) {
    const date = new Date(body.date);
    if (Number.isNaN(date.getTime())) {
      return { error: "Date is not valid." };
    }
    values.date = date;
  }

  // Advanced upgrade: category, notes, unequal splits (all optional;
  // old clients that send none of these keep working).
  if (body.category !== undefined) {
    if (!CATEGORIES.includes(body.category)) {
      return { error: `Category must be one of: ${CATEGORIES.join(", ")}.` };
    }
    values.category = body.category;
  }

  if (body.notes !== undefined) {
    if (typeof body.notes !== "string" || body.notes.length > 500) {
      return { error: "Notes must be text up to 500 characters." };
    }
    values.notes = body.notes.trim();
  }

  if (body.splitType !== undefined || body.splitDetails !== undefined) {
    const splitType = body.splitType ?? "equal";
    if (!SPLIT_TYPES.includes(splitType)) {
      return { error: `splitType must be one of: ${SPLIT_TYPES.join(", ")}.` };
    }
    values.splitType = splitType;
    if (splitType === "equal") {
      values.splitDetails = undefined;
    } else {
      if (!Array.isArray(body.splitDetails) || body.splitDetails.length === 0) {
        return { error: "splitDetails is required for an unequal split." };
      }
      const details = [];
      for (const entry of body.splitDetails) {
        const name = memberName(group, entry?.name);
        if (!name) {
          return { error: "splitDetails contains a name that is not in this group." };
        }
        const value = Number(entry?.value);
        if (!Number.isFinite(value) || value < 0) {
          return { error: "Split values must be numbers of 0 or more." };
        }
        if (value > 0) details.push({ name, value });
      }
      if (details.length === 0) {
        return { error: "At least one person must carry a share." };
      }
      const sum = details.reduce((total, d) => total + d.value, 0);
      if (splitType === "percentage" && Math.abs(sum - 100) > 0.01) {
        return { error: `Percentages must add up to 100 (they add up to ${sum}).` };
      }
      if (
        splitType === "exact" &&
        values.amount !== undefined &&
        Math.abs(sum - values.amount) > 0.01
      ) {
        return {
          error: `Exact amounts must add up to the expense amount ${values.amount} (they add up to ${sum}).`,
        };
      }
      values.splitDetails = details;
      // Keep sharedBy in sync with who actually carries a share.
      values.sharedBy = details.map((d) => d.name);
    }
  }

  return { values };
}

// GET /api/groups — list only the logged-in user's groups. 200
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const groups = await Group.find({ owner: req.user._id }).sort({
      createdAt: 1,
    });
    res.json(groups);
  })
);

// POST /api/groups — create a group. Body: { name, members: [names] }. 201
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name) {
      return res.status(400).json({ error: "Group name is required." });
    }
    const { members, error } = validateMembers(req.body?.members);
    if (error) return res.status(400).json({ error });

    const group = await Group.create({ name, members, owner: req.user._id });
    await logActivity(group._id, "group_created", `Group "${name}" created with ${members.join(", ")}.`);
    res.status(201).json(group);
  })
);

// DELETE /api/groups/:id — delete the group AND its expenses. 200
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    await Expense.deleteMany({ group: group._id });
    await Settlement.deleteMany({ group: group._id });
    await Activity.deleteMany({ group: group._id });
    await group.deleteOne();
    res.json({ message: `${group.name} and its expenses were deleted.` });
  })
);

// GET /api/groups/:id/expenses — list the group's expenses, newest first. 200
router.get(
  "/:id/expenses",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const expenses = await Expense.find({ group: group._id }).sort({
      date: -1,
      createdAt: -1,
    });
    res.json(expenses);
  })
);

// GET /api/groups/:id/settlements — Week 4 settle up: who pays whom so
// everyone ends even, in at most (members - 1) payments. Same ownership
// rule as every group route: another user's group is a 404. 200
// Returns { total, sharePerPerson, balances, payments } where payments
// are [{ from, to, amount }] (empty when the group is already settled).
router.get(
  "/:id/settlements",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const [expenses, paidSettlements] = await Promise.all([
      Expense.find({ group: group._id }),
      Settlement.find({ group: group._id }),
    ]);
    res.json(calculateSettlements(group.members, expenses, paidSettlements));
  })
);

// POST /api/groups/:id/expenses — add an expense to the group.
// Body: { description, amount, paidBy, sharedBy? }. 201
router.post(
  "/:id/expenses",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const { values, error } = validateExpenseInput(group, req.body ?? {}, {
      requireAll: true,
    });
    if (error) return res.status(400).json({ error });

    // No sharedBy sent = shared by every member of the group.
    if (values.sharedBy === undefined) values.sharedBy = [...group.members];

    const expense = await Expense.create({ ...values, group: group._id });
    await logActivity(
      group._id,
      "expense_added",
      `${expense.paidBy} paid ${inr(expense.amount)} for "${expense.description}".`
    );
    res.status(201).json(expense);
  })
);

// PUT /api/groups/:id/expenses/:expenseId — edit an expense. 200
router.put(
  "/:id/expenses/:expenseId",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const { values, error } = validateExpenseInput(group, req.body ?? {}, {
      requireAll: false,
    });
    if (error) return res.status(400).json({ error });

    // The expense must belong to THIS group — an expense id from another
    // group (even the same user's) is a 404 here.
    if (!mongoose.isValidObjectId(req.params.expenseId)) {
      return res.status(404).json({ error: "Expense not found." });
    }
    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.expenseId, group: group._id },
      values,
      { new: true, runValidators: true }
    );
    if (!expense) return res.status(404).json({ error: "Expense not found." });
    await logActivity(
      group._id,
      "expense_edited",
      `Expense "${expense.description}" (${inr(expense.amount)}, paid by ${expense.paidBy}) was edited.`
    );
    res.json(expense);
  })
);

// DELETE /api/groups/:id/expenses/:expenseId — delete an expense. 200
router.delete(
  "/:id/expenses/:expenseId",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    if (!mongoose.isValidObjectId(req.params.expenseId)) {
      return res.status(404).json({ error: "Expense not found." });
    }
    const expense = await Expense.findOneAndDelete({
      _id: req.params.expenseId,
      group: group._id,
    });
    if (!expense) return res.status(404).json({ error: "Expense not found." });
    await logActivity(
      group._id,
      "expense_deleted",
      `Expense "${expense.description}" (${inr(expense.amount)}) was deleted.`
    );
    res.json({ message: "Expense deleted." });
  })
);

// POST /api/groups/:id/settlements/pay — mark a settle-up payment as
// paid. Body: { from, to, amount }. Recorded in history and fed back
// into the settle-up maths. 201
router.post(
  "/:id/settlements/pay",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const from = memberName(group, req.body?.from);
    const to = memberName(group, req.body?.to);
    const amount = Number(req.body?.amount);
    if (!from || !to) {
      return res.status(400).json({ error: "from and to must be group members." });
    }
    if (from === to) {
      return res.status(400).json({ error: "A person cannot settle with themselves." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Amount must be a number above 0." });
    }

    const settlement = await Settlement.create({
      group: group._id,
      from,
      to,
      amount: Math.round(amount * 100) / 100,
    });
    await logActivity(
      group._id,
      "settlement_paid",
      `${from} paid ${to} ${inr(settlement.amount)} — settled up.`
    );
    res.status(201).json(settlement);
  })
);

// GET /api/groups/:id/settlements/history — paid settlements, newest
// first. 200
router.get(
  "/:id/settlements/history",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const history = await Settlement.find({ group: group._id }).sort({
      paidAt: -1,
      createdAt: -1,
    });
    res.json(history);
  })
);

// GET /api/groups/:id/activity — the group's activity feed, newest
// first (latest 100). 200
router.get(
  "/:id/activity",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const activity = await Activity.find({ group: group._id })
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(activity);
  })
);

// GET /api/groups/:id/export.csv — download the group report as CSV:
// expenses, balances, remaining payments and paid settlements. 200
router.get(
  "/:id/export.csv",
  asyncHandler(async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) return res.status(404).json({ error: "Group not found." });

    const [expenses, paidSettlements] = await Promise.all([
      Expense.find({ group: group._id }).sort({ date: 1, createdAt: 1 }),
      Settlement.find({ group: group._id }).sort({ paidAt: 1 }),
    ]);
    const result = calculateSettlements(group.members, expenses, paidSettlements);
    const cell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const lines = [
      `SplitEasy report,${cell(group.name)}`,
      `Members,${cell(group.members.join(", "))}`,
      "",
      "Expenses",
      "Date,Description,Category,Amount (INR),Paid by,Shared by,Split,Notes",
      ...expenses.map((x) =>
        [
          new Date(x.date).toISOString().slice(0, 10),
          cell(x.description),
          x.category || "other",
          x.amount,
          cell(x.paidBy),
          cell((x.sharedBy?.length ? x.sharedBy : group.members).join(", ")),
          x.splitType || "equal",
          cell(x.notes || ""),
        ].join(",")
      ),
      "",
      `Total spent (INR),${result.total}`,
      "",
      "Balances",
      "Member,Paid (INR),Share (INR),Settled (INR),Balance (INR)",
      ...result.balances.map((b) =>
        [cell(b.name), b.paid, b.share, b.settled ?? 0, b.balance].join(",")
      ),
      "",
      "Remaining payments",
      "From,To,Amount (INR)",
      ...(result.payments.length
        ? result.payments.map((p) => [cell(p.from), cell(p.to), p.amount].join(","))
        : ["All settled,,"]),
      "",
      "Paid settlements",
      "Date,From,To,Amount (INR)",
      ...paidSettlements.map((s) =>
        [
          new Date(s.paidAt).toISOString().slice(0, 10),
          cell(s.from),
          cell(s.to),
          s.amount,
        ].join(",")
      ),
    ];
    const filename = `${group.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-spliteasy-report.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(lines.join("\n"));
  })
);

export default router;
