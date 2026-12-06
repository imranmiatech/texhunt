import mongoose from "mongoose";

const adminProfileSchema = new mongoose.Schema({
  adminKey: { type: String, required: true, unique: true, default: "primary" },
  name: { type: String, required: true, default: "Master Admin" },
  email: { type: String, default: "admin@gmail.com" },
  role: { type: String, default: "Store Administrator" },
  phone: { type: String, default: "" },
  bio: { type: String, default: "" },
  avatar: { type: String, default: "" },
  updatedAt: { type: Number, default: () => Date.now() },
});

const adminProfileModel =
  mongoose.models.adminProfile ||
  mongoose.model("adminProfile", adminProfileSchema);

export default adminProfileModel;
