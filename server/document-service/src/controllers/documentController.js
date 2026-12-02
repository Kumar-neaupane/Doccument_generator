const path = require("path");
const { randomUUID } = require("crypto");
const { DeleteObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");

const Document = require("../models/Document");
const { bucket, s3Client } = require("../config/s3");

function serializeDocument(document) {
  return {
    id: document._id.toString(),
    userId: document.userId.toString(),
    originalName: document.originalName,
    fileName: document.fileName,
    bucket: document.bucket,
    objectKey: document.objectKey,
    mimeType: document.mimeType,
    size: document.size,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

async function removeUploadedObject(objectKey) {
  try {
    await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
  } catch (error) {
    console.error(
      `Failed to clean up S3 object "${objectKey}" after a metadata save failure:`,
      error.name || error.message,
    );
  }
}

const uploadDocument = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "No file uploaded. Use the \"file\" field.",
    });
  }

  const extension = path.extname(req.file.originalname).toLowerCase().slice(1);
  const objectKey = `uploads/${req.user.id}/${randomUUID()}.${extension}`;
  const fileName = path.basename(req.file.originalname);

  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: req.file.buffer,
        ContentType: req.file.mimetype,
      }),
    );
  } catch (error) {
    console.error("S3 upload failed:", error.name || error.message);

    return res.status(502).json({
      success: false,
      message: "The file could not be uploaded to storage.",
    });
  }

  try {
    const document = await Document.create({
      userId: req.user.id,
      originalName: fileName,
      fileName,
      bucket,
      objectKey,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });

    return res.status(201).json({
      success: true,
      message: "Document uploaded successfully.",
      document: serializeDocument(document),
    });
  } catch (error) {
    await removeUploadedObject(objectKey);

    console.error("Document metadata save failed:", error.name || error.message);

    return res.status(500).json({
      success: false,
      message: "The document metadata could not be saved.",
    });
  }
};

module.exports = { uploadDocument };
