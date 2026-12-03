const assert = require("node:assert/strict");
const test = require("node:test");
const { DeleteObjectCommand, PutObjectCommand } = require("@aws-sdk/client-s3");
const {
  persistGeneratedDocument,
} = require("../src/services/generatedDocumentStorage");

const userId = "507f1f77bcf86cd799439011";
const uuid = "123e4567-e89b-12d3-a456-426614174000";
const data = {
  userId,
  templateId: "sole-proprietorship-letterhead",
  templateName: "Sole Proprietorship Letterhead",
  businessType: "Sole Proprietorship",
  format: "PDF",
  fileName: "Example-Business-Letterhead.pdf",
  mimeType: "application/pdf",
  file: Buffer.from("%PDF-test"),
};

function makeDependencies({ create, send }) {
  const commands = [];
  const s3Client = {
    async send(command) {
      commands.push(command);
      return send ? send(command, commands.length) : {};
    },
  };
  const GeneratedDocument = {
    create: create || (async (metadata) => metadata),
  };

  return {
    commands,
    dependencies: {
      s3Client,
      bucket: "generated-templates",
      GeneratedDocument,
      randomUUID: () => uuid,
    },
  };
}

test("uploads the generated file and creates owner-scoped metadata", async () => {
  let savedMetadata;
  const { commands, dependencies } = makeDependencies({
    create: async (metadata) => {
      savedMetadata = metadata;
      return { ...metadata, id: "generated-record-id" };
    },
  });

  const result = await persistGeneratedDocument(data, dependencies);
  const upload = commands[0];
  const objectKey = `generated/${userId}/${uuid}.pdf`;

  assert.ok(upload instanceof PutObjectCommand);
  assert.equal(upload.input.Bucket, "generated-templates");
  assert.equal(upload.input.Key, objectKey);
  assert.equal(upload.input.Body, data.file);
  assert.equal(upload.input.ContentType, "application/pdf");
  assert.equal(commands.length, 1);
  assert.equal(savedMetadata.userId, userId);
  assert.equal(savedMetadata.bucket, "generated-templates");
  assert.equal(savedMetadata.objectKey, objectKey);
  assert.equal(savedMetadata.size, data.file.length);
  assert.equal(savedMetadata.fileName, data.fileName);
  assert.equal(result.id, "generated-record-id");
});

test("does not create metadata when the S3 upload fails", async () => {
  let metadataCreated = false;
  const { commands, dependencies } = makeDependencies({
    create: async () => {
      metadataCreated = true;
    },
    send: async () => {
      throw new Error("upload failed");
    },
  });

  await assert.rejects(
    persistGeneratedDocument(data, dependencies),
    (error) => error.code === "S3_UPLOAD_FAILED",
  );
  assert.equal(commands.length, 1);
  assert.equal(metadataCreated, false);
});

test("deletes the uploaded object when metadata creation fails", async () => {
  const { commands, dependencies } = makeDependencies({
    create: async () => {
      throw new Error("metadata failed");
    },
  });

  await assert.rejects(
    persistGeneratedDocument(data, dependencies),
    (error) => error.code === "METADATA_SAVE_FAILED",
  );
  assert.ok(commands[0] instanceof PutObjectCommand);
  assert.ok(commands[1] instanceof DeleteObjectCommand);
  assert.equal(commands[1].input.Bucket, "generated-templates");
  assert.equal(commands[1].input.Key, commands[0].input.Key);
});

test("reports when cleanup also fails after metadata creation fails", async () => {
  const { commands, dependencies } = makeDependencies({
    create: async () => {
      throw new Error("metadata failed");
    },
    send: async (_command, count) => {
      if (count === 2) throw new Error("cleanup failed");
      return {};
    },
  });

  await assert.rejects(
    persistGeneratedDocument(data, dependencies),
    (error) =>
      error.code === "METADATA_SAVE_CLEANUP_FAILED" &&
      error.cleanupError.message === "cleanup failed",
  );
  assert.ok(commands[0] instanceof PutObjectCommand);
  assert.ok(commands[1] instanceof DeleteObjectCommand);
  assert.equal(commands[1].input.Key, commands[0].input.Key);
});
