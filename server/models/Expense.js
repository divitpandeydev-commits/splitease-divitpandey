import mongoose from "mongoose";

const expenseSchema = new mongoose.Schema(
  {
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
    // The Week 2 brief sends paidBy as a person's name, e.g. "Aman".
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
