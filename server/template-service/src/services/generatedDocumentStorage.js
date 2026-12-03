const { randomUUID } = require("node:crypto");
const { DeleteObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");

class GeneratedDocumentStorageError extends Error {
  constructor(code, cause, cleanupError, objectKey) {
    super(code, { cause });
    this.name = "GeneratedDocumentStorageError";
    this.code = code;
    this.cleanupError = cleanupError;
    this.objectKey = objectKey;
  }
}

function getErrorName(error) {
  return typeof error?.name === "string" ? error.name : "UnknownError";
}

function resolveDependencies(overrides) {
  let config = {};
  if (!overrides.s3Client || !overrides.bucket) {
    try {
      config = require("../config/s3");
    } catch (error) {
      console.error("Template Service S3 configuration is unavailable:", getErrorName(error));
      throw new GeneratedDocumentStorageError("STORAGE_CONFIGURATION_FAILED", error);
    }
  }

  let GeneratedDocument = overrides.GeneratedDocument;
  if (!GeneratedDocument) {
    try {
      GeneratedDocument = require("../models/GeneratedDocument");
    } catch (error) {
      console.error("Generated document metadata model is unavailable:", getErrorName(error));
      throw new GeneratedDocumentStorageError("METADATA_MODEL_UNAVAILABLE", error);
    }
  }

  return {
    s3Client: overrides.s3Client || config.s3Client,
    bucket: overrides.bucket || config.bucket,
    GeneratedDocument,
  };
}

async function persistGeneratedDocument(data, overrides = {}) {
  const { s3Client, bucket, GeneratedDocument } = resolveDependencies(overrides);
  const extension = data.format.toLowerCase();
  const objectKey = `generated/${data.userId}/${(overrides.randomUUID || randomUUID)()}.${extension}`;
  const metadata = {
    userId: data.userId,
    templateId: data.templateId,
    templateName: data.templateName,
    businessType: data.businessType,
    format: data.format,
    originalName: data.fileName,
    fileName: data.fileName,
    bucket,
    objectKey,
    mimeType: data.mimeType,
    size: data.file.length,
  };

  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: data.file,
        ContentType: data.mimeType,
      }),
    );
  } catch (error) {
    console.error("Generated document S3 upload failed:", getErrorName(error));
    throw new GeneratedDocumentStorageError("S3_UPLOAD_FAILED", error, undefined, objectKey);
  }

  try {
    return await GeneratedDocument.create(metadata);
  } catch (metadataError) {
    try {
      await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
    } catch (cleanupError) {
      console.error("Generated document cleanup failed after metadata save failure.", {
        objectKey,
        metadataError: getErrorName(metadataError),
        cleanupError: getErrorName(cleanupError),
      });
      throw new GeneratedDocumentStorageError(
        "METADATA_SAVE_CLEANUP_FAILED",
        metadataError,
        cleanupError,
        objectKey,
      );
    }

    console.error("Generated document metadata save failed; uploaded object was removed.", {
      objectKey,
      metadataError: getErrorName(metadataError),
    });
    throw new GeneratedDocumentStorageError(
      "METADATA_SAVE_FAILED",
      metadataError,
      undefined,
      objectKey,
    );
  }
}

module.exports = { GeneratedDocumentStorageError, persistGeneratedDocument };
