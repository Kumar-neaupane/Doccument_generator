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

async function callGeneration(templateId, body = {}, profile = businessProfile) {
  const restoreFetch = setBusinessProfileFetch(profile);
  const response = makeResponse();
  try {
    await generateTemplate(
      {
        params: { templateId },
        headers: { cookie: "token=test-session" },
        body,
      },
      response,
    );
    return response;
  } finally {
    restoreFetch();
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

test("returns a valid DOCX binary with the correct API headers", async () => {
  const response = await callGeneration(letterhead.id, { format: "DOCX" });

  assert.equal(response.statusCode, 200);
  assert.equal(
    response.headers["content-type"],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.match(response.headers["content-disposition"], /\.docx"$/);
  assert.equal(response.body.subarray(0, 2).toString("ascii"), "PK");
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

test("returns binary headers and a path-safe filename", async () => {
  const hostileProfile = {
    ...businessProfile,
    businessName: "../Example\r\nCorp",
  };
  const response = await callGeneration(letterhead.id, { format: "PDF" }, hostileProfile);

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["content-type"], "application/pdf");
  assert.match(response.headers["content-disposition"], /^attachment; filename="/);
  assert.doesNotMatch(response.headers["content-disposition"], /[\\/\r\n]/);
  assert.match(response.headers["content-disposition"], /\.pdf"$/);
  assert.ok(Buffer.isBuffer(response.body));
  assert.deepEqual(getSupportedFormats(letterhead), ["PDF", "DOCX"]);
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
