const nodemailer = require("nodemailer");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SUBJECT = "Your SecureBiz Document Has Been Generated Successfully";
const DEFAULT_CLIENT_URL = "http://localhost:5173";

function parseBoolean(value) {
  if (typeof value === "boolean") return value;
  return ["1", "true", "yes", "on"].includes(
    String(value ?? "").trim().toLowerCase(),
  );
}

function readEmailConfig(env = process.env) {
  const host = String(env.EMAIL_HOST ?? "").trim();
  const port = Number(env.EMAIL_PORT);
  const user = String(env.EMAIL_USER ?? "").trim();
  const password = String(env.EMAIL_APP_PASSWORD ?? "").trim();

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !password) {
    return null;
  }

  return {
    host,
    port,
    secure: parseBoolean(env.EMAIL_SECURE),
    user,
    password,
    from: String(env.EMAIL_FROM ?? "").trim() || user,
    clientUrl: String(env.CLIENT_URL ?? "").trim() || DEFAULT_CLIENT_URL,
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatGeneratedDate(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return String(value ?? "");

  return `${new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date)} UTC`;
}

function buildDocumentUrl(clientUrl) {
  const base = String(clientUrl || DEFAULT_CLIENT_URL).replace(/\/+$/, "");
  return `${base}/templates`;
}

function buildGeneratedDocumentEmail({
  userName,
  fileName,
  format,
  templateName,
  generatedAt,
  clientUrl,
}) {
  const safeName = String(userName ?? "").trim() || "SecureBiz user";
  const safeFileName = String(fileName ?? "").trim();
  const safeFormat = String(format ?? "").trim().toUpperCase();
  const safeTemplateName = String(templateName ?? "").trim();
  const generatedDate = formatGeneratedDate(generatedAt);
  const documentUrl = buildDocumentUrl(clientUrl);

  const text = [
    `Hello ${safeName},`,
    "",
    "Good news! Your document has been generated successfully.",
    "",
    "Your document is securely stored and is now available in your SecureBiz account.",
    "",
    "Document Details",
    `- Document Name: ${safeFileName}`,
    `- Document Format: ${safeFormat}`,
    `- Template: ${safeTemplateName}`,
    `- Generated Date: ${generatedDate}`,
    "",
    "You can now log in to your SecureBiz account to view and download your document.",
    "",
    `View and Download Document: ${documentUrl}`,
    "",
    "Thank you for using SecureBiz.",
    "",
    "This is an automated notification. Please do not reply to this email.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(SUBJECT)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6fb;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 6px 24px rgba(15,23,42,0.08);">
            <tr>
              <td style="background-color:#0f766e;padding:28px 32px;color:#ffffff;">
                <div style="font-size:22px;font-weight:700;letter-spacing:0.2px;">SecureBiz</div>
                <div style="font-size:14px;opacity:0.9;margin-top:4px;">Document generation notification</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Hello ${escapeHtml(safeName)},</p>
                <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Good news! Your document has been generated successfully.</p>
                <p style="margin:0 0 24px;font-size:16px;line-height:1.6;">Your document is securely stored and is now available in your SecureBiz account.</p>

                <h2 style="margin:0 0 16px;font-size:17px;line-height:1.4;color:#0f172a;">Document Details</h2>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:separate;overflow:hidden;">
                  <tr>
                    <td style="padding:12px 16px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:700;color:#475569;width:40%;">Document Name</td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:14px;line-height:1.5;word-break:break-word;">${escapeHtml(safeFileName)}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:700;color:#475569;">Document Format</td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:14px;">${escapeHtml(safeFormat)}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;background-color:#f8fafc;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:700;color:#475569;">Template</td>
                    <td style="padding:12px 16px;border-bottom:1px solid #e2e8f0;font-size:14px;line-height:1.5;">${escapeHtml(safeTemplateName)}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;background-color:#f8fafc;font-size:14px;font-weight:700;color:#475569;">Generated Date</td>
                    <td style="padding:12px 16px;font-size:14px;line-height:1.5;">${escapeHtml(generatedDate)}</td>
                  </tr>
                </table>

                <p style="margin:24px 0;font-size:16px;line-height:1.6;">You can now log in to your SecureBiz account to view and download your document.</p>

                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 8px;">
                  <tr>
                    <td align="center" style="border-radius:8px;background-color:#0f766e;">
                      <a href="${escapeHtml(documentUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">View and Download Document</a>
                    </td>
                  </tr>
                </table>

                <p style="margin:32px 0 8px;font-size:15px;line-height:1.6;">Thank you for using SecureBiz.</p>
                <p style="margin:0;font-size:13px;line-height:1.6;color:#64748b;">This is an automated notification. Please do not reply to this email.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">SecureBiz &middot; Secure business document management</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject: SUBJECT, text, html, documentUrl };
}

function createTransporter(config) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.password,
    },
  });
}

async function sendGeneratedDocumentEmail(data, overrides = {}) {
  const config = overrides.config || readEmailConfig();
  if (!config) {
    console.warn("Generated document email notification skipped: email is not configured.");
    return { sent: false, reason: "not_configured" };
  }

  const to = typeof data?.to === "string" ? data.to.trim() : "";
  if (!EMAIL_PATTERN.test(to)) {
    console.warn("Generated document email notification skipped: recipient email is unavailable.");
    return { sent: false, reason: "recipient_unavailable" };
  }

  const email = buildGeneratedDocumentEmail({
    userName: data?.userName,
    fileName: data?.fileName,
    format: data?.format,
    templateName: data?.templateName,
    generatedAt: data?.generatedAt,
    clientUrl: config.clientUrl,
  });

  const transporter = overrides.transporter || createTransporter(config);
  const info = await transporter.sendMail({
    from: config.from,
    to,
    subject: email.subject,
    text: email.text,
    html: email.html,
  });

  return {
    sent: true,
    messageId: typeof info?.messageId === "string" ? info.messageId : undefined,
  };
}

module.exports = {
  SUBJECT,
  buildDocumentUrl,
  buildGeneratedDocumentEmail,
  createTransporter,
  readEmailConfig,
  sendGeneratedDocumentEmail,
};
