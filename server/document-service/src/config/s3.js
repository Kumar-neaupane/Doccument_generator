const path = require("path");

require("dotenv").config({ path: path.join(__dirname, "../../.env") });

const { HeadBucketCommand, S3Client } = require("@aws-sdk/client-s3");

const BUCKET_ENV_VAR = "AWS_DOCUMENTS_BUCKET";
const LOCAL_ENDPOINT_PATTERN = /(^|[/.:-])(localhost|127\.0\.0\.1|localstack)([/.:-]|$)/i;

const readValue = (name) => String(process.env[name] || "").trim();
const endpoint = readValue("S3_ENDPOINT");
const publicEndpoint = readValue("S3_PUBLIC_ENDPOINT") || endpoint;
const region = readValue("S3_REGION") || readValue("AWS_REGION");

const requiredEnvVars = [
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "S3_ENDPOINT",
  BUCKET_ENV_VAR
];

const missingEnvVars = requiredEnvVars.filter((name) => !readValue(name));

if (!region) {
  missingEnvVars.push("S3_REGION (or AWS_REGION)");
}

if (missingEnvVars.length > 0) {
  throw new Error(`Missing required S3 configuration: ${missingEnvVars.join(", ")}`);
}

if (
  process.env.NODE_ENV === "production" &&
  (LOCAL_ENDPOINT_PATTERN.test(endpoint) || LOCAL_ENDPOINT_PATTERN.test(publicEndpoint))
) {
  throw new Error(
    "Production S3 configuration must not use localhost, 127.0.0.1 or LocalStack endpoints."
  );
}

const bucket = process.env[BUCKET_ENV_VAR];

const clientOptions = {
  region,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  },
  forcePathStyle: true
};
const s3Client = new S3Client({ ...clientOptions, endpoint });
const publicS3Client =
  publicEndpoint === endpoint
    ? s3Client
    : new S3Client({ ...clientOptions, endpoint: publicEndpoint });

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
      message: `Unable to access S3 bucket "${bucket}". Check the S3 endpoint, bucket name and storage availability.`,
      code: error.name || "UnknownError"
    };

    const statusCode = error.$metadata && error.$metadata.httpStatusCode;

    if (statusCode) {
      result.statusCode = statusCode;
    }

    return result;
  }
};

module.exports = {
  bucket,
  endpoint,
  publicEndpoint,
  publicS3Client,
  region,
  s3Client,
  verifyS3Connection
};
