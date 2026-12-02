const mongoose = require("mongoose");

const businessSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, "User ID is required"],
      unique: true,
      ref: "User",
    },
    businessName: {
      type: String,
      required: [true, "Business name is required"],
      trim: true,
      maxlength: [150, "Business name is too long"],
    },
    businessType: {
      type: String,
      required: [true, "Business type is required"],
      trim: true,
    },
    businessAddress: {
      type: String,
      required: [true, "Business address is required"],
      trim: true,
      maxlength: [500, "Business address is too long"],
    },
    panNumber: {
      type: String,
      required: [true, "PAN number is required"],
      trim: true,
      uppercase: true,
      match: [/^[A-Z0-9]{9,10}$/, "Enter a valid PAN number"],
    },
    ownerName: {
      type: String,
      default: null,
      trim: true,
      maxlength: [150, "Owner name is too long"],
    },
    businessRegistrationNumber: {
      type: String,
      default: null,
      trim: true,
      maxlength: [100, "Business registration number is too long"],
    },
    contactNumber: {
      type: String,
      default: null,
      trim: true,
      maxlength: [30, "Contact number is too long"],
    },
    email: {
      type: String,
      default: null,
      trim: true,
      lowercase: true,
      maxlength: [254, "Business email is too long"],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid business email address"],
    },
  },
  { timestamps: true },
);

businessSchema.set("toJSON", {
  transform(document, returned) {
    delete returned.__v;
    returned.id = returned._id.toString();
    delete returned._id;
    return returned;
  },
});

module.exports = mongoose.model("Business", businessSchema);
