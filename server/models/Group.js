import mongoose from "mongoose";

// Week 3: a group belongs to one logged-in user (the owner). Members are
// just names inside the group (2 to 6) — they do not need accounts.
// This replaces the Week 2 Person model: people now live inside a group,
// and a group is only ever visible to its owner.
const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Group name is required."],
      trim: true,
      maxlength: 60,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    members: {
      type: [String],
      required: true,
      validate: [
        {
          validator: (members) => members.length >= 2 && members.length <= 6,
          message: "A group needs 2 to 6 members.",
        },
        {
          validator: (members) =>
            members.every((m) => typeof m === "string" && m.trim().length > 0),
          message: "Member names cannot be empty.",
        },
        {
          // "aman" and "Aman" are the same person, so compare lowercased.
          validator: (members) => {
            const lowered = members.map((m) => m.trim().toLowerCase());
            return new Set(lowered).size === lowered.length;
          },
          message: "Member names must be unique within the group.",
        },
      ],
    },
  },
  { timestamps: true }
);

export default mongoose.model("Group", groupSchema);
