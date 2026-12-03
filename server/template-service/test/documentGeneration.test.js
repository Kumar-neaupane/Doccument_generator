const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { inflateRawSync } = require("node:zlib");
const test = require("node:test");

const { TEMPLATES } = require("../src/data/templateCatalogue");
const {
  evaluateTemplateFields,
  mapBusinessProfileToTemplateData,
} = require("../src/services/businessTemplateMapping");
const {
  createDownloadFilename,
  generateDocument,
  getContentType,
  getSupportedFormats,
} = require("../src/services/documentGenerationService");
const {
  generateTemplate,
  listTemplates,
} = require("../src/controllers/templateController");
const generatedDocumentStorage = require("../src/services/generatedDocumentStorage");
const emailNotificationService = require("../src/services/emailNotificationService");

const businessProfile = {
  businessName: "Example Profile Co",
  businessType: "Sole Proprietorship",
  ownerName: "Example Owner",
  businessRegistrationNumber: null,
  panNumber: "123456789",
  businessAddress: "Kathmandu, Nepal",
  contactNumber: "+977 9800000000",
  email: "info@example.com",
};

const letterhead = TEMPLATES.find(
  ({ id }) => id === "sole-proprietorship-letterhead",
);

function makeResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };
}

function setBusinessProfileFetch(profile, status = 200) {
  const previousFetch = global.fetch;
  global.fetch = async (_url, options) => {
    assert.equal(options.headers.Cookie, "token=test-session");
    return {
      status,
      json: async () => (profile ? { success: true, business: profile } : {}),
    };
  };
  return () => {
    global.fetch = previousFetch;
  };
}

async function defaultPersistDocument(data) {
  return {
    _id: "507f1f77bcf86cd799439011",
    templateId: data.templateId,
    templateName: data.templateName,
    format: data.format,
    fileName: data.fileName,
    mimeType: data.mimeType,
    size: data.file.length,
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
  };
}

async function callGeneration(
  templateId,
  body = {},
  profile = businessProfile,
  persistDocument = defaultPersistDocument,
  emailHandler = async () => ({ sent: true }),
) {
  const restoreFetch = setBusinessProfileFetch(profile);
  const response = makeResponse();
  const previousPersist = generatedDocumentStorage.persistGeneratedDocument;
  const previousSend = emailNotificationService.sendGeneratedDocumentEmail;
  const emails = [];

  generatedDocumentStorage.persistGeneratedDocument = persistDocument;
  emailNotificationService.sendGeneratedDocumentEmail = async (data) => {
    emails.push(data);
    return emailHandler(data);
  };

  try {
    await generateTemplate(
      {
        params: { templateId },
        headers: { cookie: "token=test-session" },
        body,
        user: {
          id: "507f1f77bcf86cd799439011",
          email: "registered-user@example.com",
          fullName: "Registered User",
        },
      },
      response,
    );
    response.emails = emails;
    return response;
  } finally {
    restoreFetch();
    generatedDocumentStorage.persistGeneratedDocument = previousPersist;
    emailNotificationService.sendGeneratedDocumentEmail = previousSend;
  }
}

function extractZipEntry(buffer, targetName) {
  const centralDirectorySignature = 0x02014b50;
  const localFileSignature = 0x04034b50;
  let directoryOffset = buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  assert.notEqual(directoryOffset, -1, "DOCX central directory is missing");

  while (directoryOffset + 46 <= buffer.length) {
    if (buffer.readUInt32LE(directoryOffset) !== centralDirectorySignature) break;

    const compressionMethod = buffer.readUInt16LE(directoryOffset + 10);
    const compressedSize = buffer.readUInt32LE(directoryOffset + 20);
    const filenameLength = buffer.readUInt16LE(directoryOffset + 28);
    const extraLength = buffer.readUInt16LE(directoryOffset + 30);
    const commentLength = buffer.readUInt16LE(directoryOffset + 32);
    const localHeaderOffset = buffer.readUInt32LE(directoryOffset + 42);
    const filename = buffer
      .subarray(directoryOffset + 46, directoryOffset + 46 + filenameLength)
      .toString("utf8");

    if (filename === targetName) {
      assert.equal(buffer.readUInt32LE(localHeaderOffset), localFileSignature);
      const localFilenameLength = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataOffset =
        localHeaderOffset + 30 + localFilenameLength + localExtraLength;
      const compressed = buffer.subarray(dataOffset, dataOffset + compressedSize);

      if (compressionMethod === 0) return compressed;
      if (compressionMethod === 8) return inflateRawSync(compressed);
      throw new Error(`Unsupported ZIP compression method: ${compressionMethod}`);
    }

    directoryOffset += 46 + filenameLength + extraLength + commentLength;
  }

  throw new Error(`DOCX entry not found: ${targetName}`);
}

test("generates a valid PDF with mapped business details", async () => {
  const mapped = mapBusinessProfileToTemplateData(businessProfile);
  const file = await generateDocument(letterhead, "PDF", mapped);

  assert.ok(Buffer.isBuffer(file));
  assert.ok(file.length > 500);
  assert.equal(file.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.equal(getContentType("PDF"), "application/pdf");
});

test("PDF text contains the saved business information", async (t) => {
  const mapped = mapBusinessProfileToTemplateData(businessProfile);
  const file = await generateDocument(letterhead, "PDF", mapped);
  const result = spawnSync("pdftotext", ["-", "-"], {
    input: file,
    encoding: "utf8",
  });

  if (result.error?.code === "ENOENT") {
    t.skip("pdftotext is not installed");
    return;
  }

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Example Profile Co/);
  assert.match(result.stdout, /Kathmandu, Nepal/);
  assert.match(result.stdout, /info@example\.com/);
});

test("generates a valid DOCX package with saved business information", async () => {
  const mapped = mapBusinessProfileToTemplateData(businessProfile);
  const file = await generateDocument(letterhead, "DOCX", mapped);

  assert.ok(Buffer.isBuffer(file));
  assert.ok(file.length > 500);
  assert.equal(file.subarray(0, 2).toString("ascii"), "PK");
  assert.equal(
    getContentType("DOCX"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );

  const documentXml = extractZipEntry(file, "word/document.xml").toString("utf8");
  assert.match(documentXml, /Example Profile Co/);
  assert.match(documentXml, /Kathmandu, Nepal/);
  assert.match(documentXml, /info@example\.com/);
});

test("returns saved document metadata without exposing storage details", async () => {
  const response = await callGeneration(letterhead.id, { format: "DOCX" });

  assert.equal(response.statusCode, 201);
  assert.equal(response.headers["cache-control"], "private, no-store");
  assert.equal(response.body.success, true);
  assert.equal(response.body.document.format, "DOCX");
  assert.match(response.body.document.fileName, /\.docx$/);
  assert.equal(response.body.document.mimeType, getContentType("DOCX"));
  assert.equal(response.body.document.id, "507f1f77bcf86cd799439011");
  assert.equal("userId" in response.body.document, false);
  assert.equal("bucket" in response.body.document, false);
  assert.equal("objectKey" in response.body.document, false);
  assert.equal("url" in response.body.document, false);
});

test("sends a PDF notification to the registered account email after persistence", async () => {
  const response = await callGeneration(letterhead.id, { format: "PDF" });

  assert.equal(response.statusCode, 201);
  assert.equal(response.emails.length, 1);
  assert.deepEqual(response.emails[0], {
    to: "registered-user@example.com",
    userName: "Registered User",
    fileName: response.body.document.fileName,
    format: "PDF",
    templateName: letterhead.name,
    generatedAt: new Date("2025-01-01T00:00:00.000Z"),
  });
  assert.notEqual(response.emails[0].to, businessProfile.email);
});

test("sends a DOCX notification to the registered account email after persistence", async () => {
  const response = await callGeneration(letterhead.id, { format: "DOCX" });

  assert.equal(response.statusCode, 201);
  assert.equal(response.emails.length, 1);
  assert.equal(response.emails[0].to, "registered-user@example.com");
  assert.equal(response.emails[0].format, "DOCX");
  assert.match(response.emails[0].fileName, /\.docx$/);
});

test("does not send a notification when validation fails", async () => {
  const response = await callGeneration(
    letterhead.id,
    { format: "PDF" },
    { ...businessProfile, contactNumber: null },
  );

  assert.equal(response.statusCode, 422);
  assert.equal(response.body.code, "MISSING_REQUIRED_FIELDS");
  assert.equal(response.emails.length, 0);
});

test("does not send a notification when S3 upload fails", async () => {
  const response = await callGeneration(
    letterhead.id,
    { format: "PDF" },
    businessProfile,
    async () => {
      const error = new Error("upload failed");
      error.code = "S3_UPLOAD_FAILED";
      throw error;
    },
  );

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.code, "S3_UPLOAD_FAILED");
  assert.equal(response.emails.length, 0);
});

test("does not send a notification when metadata persistence fails", async () => {
  const response = await callGeneration(
    letterhead.id,
    { format: "PDF" },
    businessProfile,
    async () => {
      const error = new Error("metadata failed");
      error.code = "METADATA_SAVE_FAILED";
      throw error;
    },
  );

  assert.equal(response.statusCode, 500);
  assert.equal(response.body.code, "METADATA_SAVE_FAILED");
  assert.equal(response.emails.length, 0);
});

test("keeps the generated document when email delivery fails", async () => {
  const response = await callGeneration(
    letterhead.id,
    { format: "PDF" },
    businessProfile,
    defaultPersistDocument,
    async () => {
      throw new Error("smtp unavailable");
    },
  );

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.emails.length, 1);
});

test("does not generate when required business fields are missing", async () => {
  const incompleteProfile = { ...businessProfile, contactNumber: null };
  const fieldStatus = evaluateTemplateFields(letterhead, incompleteProfile);
  assert.deepEqual(fieldStatus.missingFields, ["contactNumber"]);

  const response = await callGeneration(
    letterhead.id,
    { format: "PDF" },
    incompleteProfile,
  );

  assert.equal(response.statusCode, 422);
  assert.equal(response.body.code, "MISSING_REQUIRED_FIELDS");
  assert.deepEqual(response.body.missingFields, ["contactNumber"]);
});

test("rejects inactive, unsupported, mismatched, and unrequested formats", async () => {
  const unknown = await callGeneration("not-a-template");
  assert.equal(unknown.statusCode, 404);
  assert.equal(unknown.body.code, "TEMPLATE_NOT_FOUND");

  const inactive = await callGeneration("legacy-private-limited-invoice");
  assert.equal(inactive.statusCode, 404);
  assert.equal(inactive.body.code, "TEMPLATE_NOT_FOUND");

  const unsupported = await callGeneration("sole-proprietorship-invoice");
  assert.equal(unsupported.statusCode, 501);
  assert.equal(unsupported.body.code, "TEMPLATE_NOT_IMPLEMENTED");

  const mismatch = await callGeneration(
    letterhead.id,
    { format: "PDF" },
    { ...businessProfile, businessType: "Partnership" },
  );
  assert.equal(mismatch.statusCode, 422);
  assert.equal(mismatch.body.code, "TEMPLATE_BUSINESS_TYPE_MISMATCH");

  const badFormat = await callGeneration(letterhead.id, { format: "TXT" });
  assert.equal(badFormat.statusCode, 415);
  assert.equal(badFormat.body.code, "UNSUPPORTED_FORMAT");
});

test("generation ignores no client-supplied profile data", async () => {
  const response = await callGeneration(letterhead.id, {
    format: "PDF",
    business: { businessName: "Untrusted Name" },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.code, "INVALID_GENERATION_OPTIONS");
});

test("returns a path-safe generated filename in the saved metadata", async () => {
  const hostileProfile = {
    ...businessProfile,
    businessName: "../Example\r\nCorp",
  };
  const response = await callGeneration(letterhead.id, { format: "PDF" }, hostileProfile);

  assert.equal(response.statusCode, 201);
  assert.match(response.body.document.fileName, /\.pdf$/);
  assert.doesNotMatch(response.body.document.fileName, /[\\/\r\n]/);
  assert.deepEqual(getSupportedFormats(letterhead), ["PDF", "DOCX"]);
});

test("reports when a metadata failure leaves storage cleanup unresolved", async () => {
  const response = await callGeneration(
    letterhead.id,
    { format: "PDF" },
    businessProfile,
    async () => {
      const error = new Error("cleanup failed");
      error.code = "METADATA_SAVE_CLEANUP_FAILED";
      throw error;
    },
  );

  assert.equal(response.statusCode, 500);
  assert.equal(response.body.code, "METADATA_SAVE_CLEANUP_FAILED");
  assert.equal(response.body.reconciliationRequired, true);
  assert.match(response.body.message, /cleanup failed/i);
  assert.equal("objectKey" in response.body, false);
});

test("creates filename with an extension for only supported formats", () => {
  assert.equal(
    createDownloadFilename("../Acme/Corp", "Business Letterhead", "DOCX"),
    "Acme-Corp-Business-Letterhead.docx",
  );
});

test("catalogue advertises generation only for implemented templates", () => {
  const response = makeResponse();
  listTemplates({ query: {} }, response);
  const templates = response.body.templates;
  const supported = templates
    .filter(({ generationSupported }) => generationSupported)
    .map(({ id }) => id);

  assert.deepEqual(supported.sort(), [
    "other-business-letterhead",
    "private-limited-letterhead",
    "public-limited-letterhead",
    "sole-proprietorship-letterhead",
  ]);
  assert.ok(templates.every((template) => !("isActive" in template)));
});
