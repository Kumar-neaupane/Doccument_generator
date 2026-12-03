const assert = require("node:assert/strict");
const { test } = require("node:test");
const { GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

test("signs document downloads for the public endpoint while S3 uses the internal endpoint", async () => {
  const configPath = require.resolve("../src/config/s3");
  const testEnvironment = {
    AWS_REGION: "ap-northeast-1",
    S3_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "audit-test",
    AWS_SECRET_ACCESS_KEY: "audit-test",
    AWS_DOCUMENTS_BUCKET: "business-documents",
    S3_ENDPOINT: "http://localstack:4566",
    S3_PUBLIC_ENDPOINT: "http://localhost:4566",
    NODE_ENV: "development",
  };
  const previousEnvironment = Object.fromEntries(
    Object.keys(testEnvironment).map((key) => [key, process.env[key]]),
  );

  try {
    Object.assign(process.env, testEnvironment);
    delete require.cache[configPath];
    const config = require("../src/config/s3");

    assert.equal(config.region, "us-east-1");
    assert.equal(config.bucket, "business-documents");
    assert.equal((await config.s3Client.config.endpoint()).hostname, "localstack");
    assert.equal((await config.publicS3Client.config.endpoint()).hostname, "localhost");

    const signedUrl = await getSignedUrl(
      config.publicS3Client,
      new GetObjectCommand({
        Bucket: config.bucket,
        Key: "uploads/test.pdf",
      }),
    );
    const url = new URL(signedUrl);

    assert.equal(url.host, "localhost:4566");
    assert.equal(url.searchParams.get("X-Amz-SignedHeaders"), "host");
  } finally {
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete require.cache[configPath];
  }
});
