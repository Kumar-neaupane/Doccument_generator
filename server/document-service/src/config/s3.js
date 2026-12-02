const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../../.env") });

const { HeadBucketCommand, S3Client } = require("@aws-sdk/client-s3");

const BUCKET_ENV_VAR = "AWS_DOCUMENTS_BUCKET";

const requiredEnvVars = [
  "AWS_REGION",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "S3_ENDPOINT",
  BUCKET_ENV_VAR
];

const missingEnvVars = requiredEnvVars.filter((name) => !process.env[name]);

if (missingEnvVars.length > 0) {
  throw new Error(`Missing required S3 configuration: ${missingEnvVars.join(", ")}`);
}

const bucket = process.env[BUCKET_ENV_VAR];

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  },
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: true
});

const verifyS3Connection = async () => {
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: bucket }));

    return {
      success: true,
      bucket,
      message: `S3 bucket "${bucket}" is accessible.`
    };
  } catch (error) {
    const result = {
      success: false,
      bucket,
      message: `Unable to access S3 bucket "${bucket}". Check the S3 endpoint, bucket name and LocalStack availability.`,
      code: error.name || "UnknownError"
    };

    const statusCode = error.$metadata && error.$metadata.httpStatusCode;

    if (statusCode) {
      result.statusCode = statusCode;
    }

    return result;
  }
};

module.exports = { bucket, s3Client, verifyS3Connection };
