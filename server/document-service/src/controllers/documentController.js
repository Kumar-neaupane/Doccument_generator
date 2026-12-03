const path = require("path");
const { randomUUID } = require("crypto");
const mongoose = require("mongoose");
const { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const Document = require("../models/Document");
const { bucket, s3Client } = require("../config/s3");

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const DEFAULT_DOWNLOAD_URL_EXPIRY_SECONDS = 300;
const S3_ENDPOINT = process.env.S3_ENDPOINT;
const PUBLIC_S3_ENDPOINT = process.env.S3_PUBLIC_ENDPOINT || S3_ENDPOINT;
const configuredDownloadExpiry = Number.parseInt(process.env.DOWNLOAD_URL_EXPIRY_SECONDS, 10);
const DOWNLOAD_URL_EXPIRY_SECONDS =
  Number.isInteger(configuredDownloadExpiry) && configuredDownloadExpiry > 0
    ? configuredDownloadExpiry
    : DEFAULT_DOWNLOAD_URL_EXPIRY_SECONDS;

function buildContentDisposition(fileName) {
  const name = String(fileName || "download");
  const fallback = name.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function parsePositiveInteger(value, fallback) {
  if (value === undefined || value === "") return fallback;
  if (!/^\d+$/.test(String(value))) return null;

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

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

const listDocuments = async (req, res) => {
  const page = parsePositiveInteger(req.query.page, DEFAULT_PAGE);
  const limit = parsePositiveInteger(req.query.limit, DEFAULT_LIMIT);

  if (page === null || limit === null) {
    return res.status(400).json({
      success: false,
      message: "Page and limit must be positive integers.",
    });
  }

  if (limit > MAX_LIMIT) {
    return res.status(400).json({
      success: false,
      message: `Limit cannot be greater than ${MAX_LIMIT}.`,
    });
  }

  const filter = { userId: req.user.id };

  try {
    const [documents, total] = await Promise.all([
      Document.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Document.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      documents: documents.map(serializeDocument),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Document listing failed:", error.name || error.message);

    return res.status(500).json({
      success: false,
      message: "Documents could not be loaded.",
    });
  }
};

const downloadDocument = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ success: false, message: "Document not found." });
  }

  let document;

  try {
    document = await Document.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });
  } catch (error) {
    console.error("Document lookup failed:", error.name || error.message);

    return res.status(500).json({
      success: false,
      message: "The document could not be loaded.",
    });
  }

  if (!document) {
    return res.status(404).json({ success: false, message: "Document not found." });
  }

  try {
    const signedUrl = await getSignedUrl(
      s3Client,
      new GetObjectCommand({
        Bucket: document.bucket,
        Key: document.objectKey,
        ResponseContentType: document.mimeType,
        ResponseContentDisposition: buildContentDisposition(document.originalName),
      }),
      { expiresIn: DOWNLOAD_URL_EXPIRY_SECONDS },
    );

    const downloadUrl =
      PUBLIC_S3_ENDPOINT && S3_ENDPOINT && PUBLIC_S3_ENDPOINT !== S3_ENDPOINT
        ? signedUrl.replace(
            S3_ENDPOINT.replace(/\/+$/, ""),
            PUBLIC_S3_ENDPOINT.replace(/\/+$/, ""),
          )
        : signedUrl;

    return res.status(200).json({
      success: true,
      documentId: document._id.toString(),
      fileName: document.originalName,
      mimeType: document.mimeType,
      downloadUrl,
      expiresIn: DOWNLOAD_URL_EXPIRY_SECONDS,
    });
  } catch (error) {
    console.error("Download URL generation failed:", error.name || error.message);

    return res.status(500).json({
      success: false,
      message: "A download link could not be generated.",
    });
  }
};

const deleteDocument = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ success: false, message: "Document not found." });
  }

  let document;

  try {
    document = await Document.findOne({
      _id: req.params.id,
      userId: req.user.id,
    });
  } catch (error) {
    console.error("Document lookup failed:", error.name || error.message);

    return res.status(500).json({
      success: false,
      message: "The document could not be loaded.",
    });
  }

  if (!document) {
    return res.status(404).json({ success: false, message: "Document not found." });
  }

  try {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: document.bucket,
        Key: document.objectKey,
      }),
    );
  } catch (error) {
    console.error("S3 deletion failed:", error.name || error.message);

    return res.status(502).json({
      success: false,
      message: "The document could not be deleted from storage.",
    });
  }

  try {
    await Document.deleteOne({
      _id: document._id,
      userId: req.user.id,
    });
  } catch (error) {
    console.error("Document metadata deletion failed:", error.name || error.message);

    return res.status(500).json({
      success: false,
      message: "The file was removed from storage, but its metadata could not be deleted.",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Document deleted successfully.",
    documentId: document._id.toString(),
  });
};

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
    let cleanupFailed = false;

    try {
      await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    } catch (cleanupError) {
      cleanupFailed = true;
      console.error(
        "Document cleanup failed after metadata save failure:",
        cleanupError.name || cleanupError.message,
      );
    }

    console.error("Document metadata save failed:", error.name || error.message);

    return res.status(500).json({
      success: false,
      message: cleanupFailed
        ? "The document metadata could not be saved, and storage cleanup failed. The uploaded object may require reconciliation."
        : "The document metadata could not be saved. The uploaded file was removed.",
    });
  }
};

module.exports = { deleteDocument, downloadDocument, listDocuments, uploadDocument };
