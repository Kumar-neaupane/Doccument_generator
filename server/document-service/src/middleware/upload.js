const path = require("path");
const multer = require("multer");

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const UPLOAD_FIELD_NAME = "file";

const ALLOWED_MIME_TYPES = Object.freeze({
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
});

const UNSUPPORTED_FILE_MESSAGE = "Only PDF, DOC and DOCX files are allowed.";

function getExtension(fileName) {
  return path.extname(String(fileName || "")).toLowerCase().slice(1);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
  fileFilter(req, file, callback) {
    const extension = getExtension(file.originalname);
    const expectedMimeType = ALLOWED_MIME_TYPES[extension];
    const mimeType = String(file.mimetype || "").toLowerCase();

    if (!expectedMimeType) {
      const error = new Error(UNSUPPORTED_FILE_MESSAGE);
      error.statusCode = 415;
      return callback(error);
    }

    if (mimeType !== expectedMimeType) {
      const error = new Error(`This ${extension.toUpperCase()} file has an unexpected file type.`);
      error.statusCode = 415;
      return callback(error);
    }

    return callback(null, true);
  },
});

function uploadSingleFile(req, res, next) {
  upload.single(UPLOAD_FIELD_NAME)(req, res, (error) => {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          success: false,
          message: "File is too large. Maximum size is 10 MB.",
        });
      }

      if (error.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({
          success: false,
          message: `Unexpected file field. Use "${UPLOAD_FIELD_NAME}".`,
        });
      }

      return res.status(400).json({
        success: false,
        message: "The file could not be processed.",
      });
    }

    return res.status(error.statusCode || 400).json({
      success: false,
      message: error.message || "The file could not be processed.",
    });
  });
}

module.exports = {
  uploadSingleFile,
  MAX_FILE_SIZE,
  UPLOAD_FIELD_NAME,
  ALLOWED_MIME_TYPES,
};
