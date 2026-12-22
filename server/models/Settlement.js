import mongoose from "mongoose";

// A settlement payment that has actually been made ("Karan paid Aman
// ₹400"), recorded when the user marks a settle-up payment as paid.
// Paid settlements are fed back into the settle-up maths, so the
// remaining payments shrink accordingly. History is kept per group.
const settlementSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Group",
      required: true,
    },
    from: { type: String, required: true, trim: true },
    to: { type: String, required: true, trim: true },
    amount: {
      type: Number,
      required: true,
      min: [0.01, "Amount must be above 0."],
    },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("Settlement", settlementSchema);
