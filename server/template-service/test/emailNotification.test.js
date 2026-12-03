const assert = require("node:assert/strict");
const test = require("node:test");

const {
  SUBJECT,
  buildDocumentUrl,
  buildGeneratedDocumentEmail,
  readEmailConfig,
  sendGeneratedDocumentEmail,
} = require("../src/services/emailNotificationService");

const emailConfig = {
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  user: "kumarneupane712@gmail.com",
  password: "app-password",
  from: "SecureBiz <kumarneupane712@gmail.com>",
  clientUrl: "http://localhost:5173",
};

const documentData = {
  userName: "Registered User",
  fileName: "Example-Business-Letterhead.pdf",
  format: "PDF",
  templateName: "Sole Proprietorship Letterhead",
  generatedAt: new Date("2025-01-02T03:04:00.000Z"),
  clientUrl: "http://localhost:5173",
};

test("reads Gmail SMTP settings from environment variables", () => {
  const config = readEmailConfig({
    EMAIL_HOST: "smtp.gmail.com",
    EMAIL_PORT: "587",
    EMAIL_SECURE: "false",
    EMAIL_USER: "kumarneupane712@gmail.com",
    EMAIL_APP_PASSWORD: "app-password",
    EMAIL_FROM: "SecureBiz <kumarneupane712@gmail.com>",
    CLIENT_URL: "http://localhost:5173",
  });

  assert.deepEqual(config, emailConfig);
});

test("does not read incomplete email configuration", () => {
  assert.equal(readEmailConfig({ EMAIL_HOST: "smtp.gmail.com" }), null);
});

test("builds the expected subject, details, secure link, and footer", () => {
  const email = buildGeneratedDocumentEmail(documentData);

  assert.equal(email.subject, SUBJECT);
  assert.equal(
    email.subject,
    "Your SecureBiz Document Has Been Generated Successfully",
  );
  assert.match(email.text, /Hello Registered User,/);
  assert.match(email.text, /Example-Business-Letterhead\.pdf/);
  assert.match(email.text, /Document Format: PDF/);
  assert.match(email.text, /Sole Proprietorship Letterhead/);
  assert.match(email.text, /January 2, 2025/);
  assert.match(email.text, /Thank you for using SecureBiz\./);
  assert.match(email.text, /This is an automated notification/);
  assert.match(email.text, /View and Download Document: http:\/\/localhost:5173\/templates/);
  assert.match(email.html, /View and Download Document/);
  assert.match(email.html, /href="http:\/\/localhost:5173\/templates"/);
  assert.equal(email.documentUrl, "http://localhost:5173/templates");
});

test("never builds public S3 or pre-signed download links", () => {
  const email = buildGeneratedDocumentEmail(documentData);
  const combined = `${email.text}\n${email.html}`;

  assert.doesNotMatch(combined, /s3[.-]|amazonaws|localhost:4566|X-Amz-/i);
  assert.equal(
    buildDocumentUrl("https://securebiz.example.com/"),
    "https://securebiz.example.com/templates",
  );
});

test("escapes user-controlled values in the HTML body", () => {
  const email = buildGeneratedDocumentEmail({
    ...documentData,
    userName: "<script>alert(1)</script>",
    fileName: "Bad <File>.pdf",
    templateName: "\"Quoted\" & <Template>",
  });

  assert.doesNotMatch(email.html, /<script>alert\(1\)<\/script>/);
  assert.match(email.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(email.html, /Bad &lt;File&gt;\.pdf/);
  assert.match(email.html, /&quot;Quoted&quot; &amp; &lt;Template&gt;/);
});

test("sends from the configured sender to the authenticated account email", async () => {
  let message;
  const transporter = {
    async sendMail(payload) {
      message = payload;
      return { messageId: "test-message-id" };
    },
  };

  const result = await sendGeneratedDocumentEmail(
    {
      to: "registered-user@gmail.com",
      ...documentData,
    },
    { config: emailConfig, transporter },
  );

  assert.equal(result.sent, true);
  assert.equal(result.messageId, "test-message-id");
  assert.equal(message.from, "SecureBiz <kumarneupane712@gmail.com>");
  assert.equal(message.to, "registered-user@gmail.com");
  assert.equal(message.subject, SUBJECT);
  assert.match(message.html, /registered-user|Registered User/);
  assert.match(message.text, /Example-Business-Letterhead\.pdf/);
});

test("skips sending when the recipient account email is unavailable", async () => {
  let sent = false;
  const transporter = {
    async sendMail() {
      sent = true;
    },
  };

  const result = await sendGeneratedDocumentEmail(
    { to: "", ...documentData },
    { config: emailConfig, transporter },
  );

  assert.deepEqual(result, { sent: false, reason: "recipient_unavailable" });
  assert.equal(sent, false);
});

test("skips sending when email configuration is missing", async () => {
  const previous = {
    EMAIL_HOST: process.env.EMAIL_HOST,
    EMAIL_PORT: process.env.EMAIL_PORT,
    EMAIL_USER: process.env.EMAIL_USER,
    EMAIL_APP_PASSWORD: process.env.EMAIL_APP_PASSWORD,
    EMAIL_FROM: process.env.EMAIL_FROM,
    CLIENT_URL: process.env.CLIENT_URL,
  };

  delete process.env.EMAIL_HOST;
  delete process.env.EMAIL_PORT;
  delete process.env.EMAIL_USER;
  delete process.env.EMAIL_APP_PASSWORD;
  delete process.env.EMAIL_FROM;
  delete process.env.CLIENT_URL;

  try {
    const result = await sendGeneratedDocumentEmail({
      to: "registered-user@gmail.com",
      ...documentData,
    });

    assert.deepEqual(result, { sent: false, reason: "not_configured" });
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("propagates SMTP delivery errors so the caller can log them safely", async () => {
  const transporter = {
    async sendMail() {
      throw new Error("SMTP failure");
    },
  };

  await assert.rejects(
    sendGeneratedDocumentEmail(
      { to: "registered-user@gmail.com", ...documentData },
      { config: emailConfig, transporter },
    ),
    /SMTP failure/,
  );
});
