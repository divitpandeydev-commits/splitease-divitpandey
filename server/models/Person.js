import mongoose from "mongoose";

const personSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required."],
      trim: true,
      minlength: 1,
      maxlength: 50,
      unique: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Person", personSchema);
