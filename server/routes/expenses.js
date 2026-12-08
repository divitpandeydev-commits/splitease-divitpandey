import express from "express";
import Person from "../models/Person.js";
import Expense from "../models/Expense.js";

const router = express.Router();

// Shared validation for POST (all fields required) and PUT (only the
// fields actually sent are checked). Returns an error string, or null.
async function validateExpenseInput(body, { requireAll }) {
  if (requireAll || body.description !== undefined) {
    if (typeof body.description !== "string" || !body.description.trim()) {
      return "Description is required.";
    }
  }
  if (requireAll || body.amount !== undefined) {
    if (
      typeof body.amount !== "number" ||
      !Number.isFinite(body.amount) ||
      body.amount <= 0
    ) {
      return "Amount must be a number above 0.";
    }
  }
  if (requireAll || body.paidBy !== undefined) {
    if (typeof body.paidBy !== "string" || !body.paidBy.trim()) {
      return "paidBy is required.";
    }
    const person = await Person.findOne({ name: body.paidBy.trim() });
    if (!person) {
      return `Unknown person: ${body.paidBy.trim()}. Add them to the group first.`;
    }
  }
  if (body.sharedBy !== undefined) {
    if (
      !Array.isArray(body.sharedBy) ||
      body.sharedBy.some((n) => typeof n !== "string" || !n.trim())
    ) {
      return "sharedBy must be a list of people's names.";
    }
    const people = await Person.find({
      name: { $in: body.sharedBy.map((n) => n.trim()) },
    });
    if (people.length !== body.sharedBy.length) {
      return "sharedBy contains a name that is not in the group.";
    }
  }
  return null;
}

// GET /api/expenses — list all expenses, newest first. 200
router.get("/", async (req, res, next) => {
  try {
    const expenses = await Expense.find().sort({ date: -1, createdAt: -1 });
    res.json(expenses);
  } catch (err) {
    next(err);
  }
});

// POST /api/expenses — add an expense.
// Body: { description, amount, paidBy }. 201
router.post("/", async (req, res, next) => {
  try {
    const error = await validateExpenseInput(req.body ?? {}, { requireAll: true });
    if (error) return res.status(400).json({ error });

    // No sharedBy sent = shared by everyone (Week 1 behaviour).
    let sharedBy = req.body.sharedBy;
    if (sharedBy === undefined) {
      const people = await Person.find();
      sharedBy = people.map((p) => p.name);
    }

    const expense = await Expense.create({
      description: req.body.description.trim(),
      amount: req.body.amount,
      paidBy: req.body.paidBy.trim(),
      sharedBy,
      date: req.body.date ? new Date(req.body.date) : undefined,
    });
    res.status(201).json(expense);
  } catch (err) {
    next(err);
  }
});

// PUT /api/expenses/:id — edit an expense. 200
router.put("/:id", async (req, res, next) => {
  try {
    const error = await validateExpenseInput(req.body ?? {}, { requireAll: false });
    if (error) return res.status(400).json({ error });

    const updates = {};
    if (req.body.description !== undefined) updates.description = req.body.description.trim();
    if (req.body.amount !== undefined) updates.amount = req.body.amount;
    if (req.body.paidBy !== undefined) updates.paidBy = req.body.paidBy.trim();
    if (req.body.sharedBy !== undefined) updates.sharedBy = req.body.sharedBy;
    if (req.body.date !== undefined) updates.date = new Date(req.body.date);

    const expense = await Expense.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    });
    if (!expense) return res.status(404).json({ error: "Expense not found." });
    res.json(expense);
  } catch (err) {
    if (err?.name === "CastError") {
      return res.status(404).json({ error: "Expense not found." });
    }
    next(err);
  }
});

// DELETE /api/expenses/:id — delete an expense. 200
router.delete("/:id", async (req, res, next) => {
  try {
    const expense = await Expense.findByIdAndDelete(req.params.id);
    if (!expense) return res.status(404).json({ error: "Expense not found." });
    res.json({ message: "Expense deleted." });
  } catch (err) {
    if (err?.name === "CastError") {
      return res.status(404).json({ error: "Expense not found." });
    }
    next(err);
  }
});

export default router;
