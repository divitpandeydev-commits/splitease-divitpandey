import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema(
  {
    // Week 3: every expense belongs to one group, and the group belongs
    // to one user — so an expense is only reachable by its group's owner.
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Group",
      required: true,
    },
    description: {
      type: String,
      required: [true, "Description is required."],
      trim: true,
      maxlength: 200,
    },
    amount: {
      type: Number,
      required: [true, "Amount is required."],
      min: [0.01, "Amount must be above 0."],
    },
    // paidBy is a group member's name, e.g. "Aman". The route checks the
    // name really is a member of this expense's group.
    paidBy: {
      type: String,
      required: [true, "paidBy is required."],
      trim: true,
    },
    // Week 1 stretch goal, kept so the existing app keeps working:
    // which people share this expense. Empty/missing = everyone.
    sharedBy: { type: [String], default: undefined },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("Expense", expenseSchema);
