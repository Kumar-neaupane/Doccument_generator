const mongoose = require("mongoose");

const generatedDocumentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, "User ID is required"],
    },
    templateId: {
      type: String,
      required: [true, "Template ID is required"],
      trim: true,
      maxlength: [120, "Template ID is too long"],
    },
    templateName: {
      type: String,
      required: [true, "Template name is required"],
      trim: true,
      maxlength: [150, "Template name is too long"],
    },
    businessType: {
      type: String,
      required: [true, "Business type is required"],
      trim: true,
    },
    format: {
      type: String,
      required: [true, "File format is required"],
      enum: ["PDF", "DOCX"],
    },
    originalName: {
      type: String,
      required: [true, "Original file name is required"],
      trim: true,
      maxlength: [255, "Original file name is too long"],
    },
    fileName: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
      maxlength: [255, "File name is too long"],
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
      enum: [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ],
    },
    size: {
      type: Number,
      required: [true, "File size is required"],
      min: [1, "File size must be greater than zero"],
    },
  },
  { timestamps: true },
);

generatedDocumentSchema.index({ userId: 1, createdAt: -1 });

generatedDocumentSchema.set("toJSON", {
  transform(document, returned) {
    delete returned.__v;
    returned.id = returned._id.toString();
    delete returned._id;
    return returned;
  },
});

module.exports = mongoose.model("GeneratedDocument", generatedDocumentSchema);
