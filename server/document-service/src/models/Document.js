const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, "User ID is required"],
      ref: "User",
      index: true,
    },
    originalName: {
      type: String,
      required: [true, "Original file name is required"],
      trim: true,
    },
    fileName: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
    },
    bucket: {
      type: String,
      required: [true, "Bucket is required"],
      trim: true,
    },
    objectKey: {
      type: String,
      required: [true, "Object key is required"],
      trim: true,
      unique: true,
    },
    mimeType: {
      type: String,
      required: [true, "MIME type is required"],
      trim: true,
    },
    size: {
      type: Number,
      required: [true, "File size is required"],
      min: [1, "File size must be greater than zero"],
    },
  },
  { timestamps: true },
);

documentSchema.set("toJSON", {
  transform(document, returned) {
    delete returned.__v;
    returned.id = returned._id.toString();
    delete returned._id;
    return returned;
  },
});

module.exports = mongoose.model("Document", documentSchema);
