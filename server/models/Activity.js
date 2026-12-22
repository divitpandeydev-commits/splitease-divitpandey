import mongoose from "mongoose";

// One entry in a group's activity feed: expense added/edited/deleted,
// settlement marked paid, group created. Messages are human-readable
// sentences built by the routes; the feed is newest first.
const activitySchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Group",
      required: true,
    },
    type: {
      type: String,
      enum: [
        "group_created",
        "expense_added",
        "expense_edited",
        "expense_deleted",
        "settlement_paid",
      ],
      required: true,
    },
    message: { type: String, required: true, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

export default mongoose.model("Activity", activitySchema);
