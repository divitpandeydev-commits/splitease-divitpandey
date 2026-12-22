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
    // Advanced upgrade (post Week 4): categories, notes and unequal
    // splits. All optional with safe defaults, so expenses created by
    // earlier versions keep working unchanged (category "other",
    // equal split among sharedBy).
    category: {
      type: String,
      enum: ["food", "travel", "rent", "bills", "shopping", "other"],
      default: "other",
    },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    splitType: {
      type: String,
      enum: ["equal", "percentage", "exact", "shares"],
      default: "equal",
    },
    // For unequal splits: [{ name, value }] where value is a percentage,
    // an exact rupee amount, or a share weight, depending on splitType.
    // The route validates that the values add up correctly.
    splitDetails: {
      type: [
        {
          _id: false,
          name: { type: String, required: true, trim: true },
          value: { type: Number, required: true, min: 0 },
        },
      ],
      default: undefined,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Expense", expenseSchema);
