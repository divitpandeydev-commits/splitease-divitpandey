import express from "express";
import Person from "../models/Person.js";
import Expense from "../models/Expense.js";

const router = express.Router();

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/people — list all people. 200
router.get("/", async (req, res, next) => {
  try {
    const people = await Person.find().sort({ createdAt: 1 });
    res.json(people);
  } catch (err) {
    next(err);
  }
});

// POST /api/people — add a person. Body: { name }. Reject duplicates. 201
router.post("/", async (req, res, next) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name) {
      return res.status(400).json({ error: "Name is required." });
    }
    // Case-insensitive duplicate check ("aman" is the same person as "Aman").
    const existing = await Person.findOne({
      name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
    });
    if (existing) {
      return res.status(400).json({ error: `${name} is already in the group.` });
    }
    const person = await Person.create({ name });
    res.status(201).json(person);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/people/:id — remove the person AND their expenses. 200
router.delete("/:id", async (req, res, next) => {
  try {
    const person = await Person.findById(req.params.id);
    if (!person) {
      return res.status(404).json({ error: "Person not found." });
    }
    await Expense.deleteMany({ paidBy: person.name });
    await person.deleteOne();
    res.json({ message: `${person.name} and their expenses were deleted.` });
  } catch (err) {
    if (err?.name === "CastError") {
      return res.status(404).json({ error: "Person not found." });
    }
    next(err);
  }
});

export default router;
