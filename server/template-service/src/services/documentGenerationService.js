const PDFDocument = require("pdfkit");
const {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} = require("docx");

const { FIELD_DEFINITIONS } = require("./businessTemplateMapping");
const { getTemplateDefinition } = require("../data/templateDefinitions");

const CONTENT_TYPES = {
  PDF: "application/pdf",
  DOCX: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function getSupportedFormats(template) {
  const formats = Array.isArray(template?.formats) ? template.formats : [template?.format];
  return [...new Set(
    formats
      .filter((format) => typeof format === "string")
      .map((format) => format.trim().toUpperCase())
      .filter((format) => Object.hasOwn(CONTENT_TYPES, format)),
  )];
}

function getLetterheadContent(template, mappedData) {
  const definition = getTemplateDefinition(template?.id);
  if (!definition || definition.layout !== "business-letterhead") return null;

  const availableFields = Array.isArray(template.availableFields)
    ? template.availableFields
    : [];
  const details = availableFields
    .filter((field) => FIELD_DEFINITIONS[field] && mappedData[field])
    .map((field) => ({
      label: FIELD_DEFINITIONS[field].label,
      value: mappedData[field],
    }));

  return {
    businessName: mappedData.businessName,
    details,
    signature: availableFields.includes("ownerName")
      ? mappedData.ownerName || mappedData.businessName
      : mappedData.businessName,
  };
}

function writeCenteredDetail(pdf, label, value, left, width) {
  const labelText = `${label}: `;
  const valueText = String(value);
  const fontSize = 9;
  const lineHeight = 13;

  pdf.font("Helvetica-Bold").fontSize(fontSize);
  const labelWidth = pdf.widthOfString(labelText);
  pdf.font("Helvetica").fontSize(fontSize);
  const valueWidth = pdf.widthOfString(valueText);
  const y = pdf.y;

  if (labelWidth + valueWidth <= width) {
    const startX = left + (width - labelWidth - valueWidth) / 2;
    pdf
      .font("Helvetica-Bold")
      .fontSize(fontSize)
      .fillColor("#334155")
      .text(labelText, startX, y, { lineBreak: false });
    pdf
      .font("Helvetica")
      .fontSize(fontSize)
      .fillColor("#334155")
      .text(valueText, startX + labelWidth, y, { lineBreak: false });
    pdf.x = left;
    pdf.y = y + lineHeight;
    return;
  }

  pdf
    .font("Helvetica")
    .fontSize(fontSize)
    .fillColor("#334155")
    .text(`${labelText}${valueText}`, left, y, { width, align: "center" });
  pdf.moveDown(0.15);
}

function renderPdf(content) {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({
      size: "A4",
      margins: { top: 54, right: 54, bottom: 54, left: 54 },
      info: {
        Title: "Business Letterhead",
        Author: "SecureBiz",
      },
    });
    const chunks = [];

    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.once("error", reject);
    pdf.once("end", () => resolve(Buffer.concat(chunks)));

    try {
      const left = pdf.page.margins.left;
      const width = pdf.page.width - left - pdf.page.margins.right;

      pdf
        .font("Helvetica-Bold")
        .fontSize(22)
        .fillColor("#142d4e")
        .text(content.businessName, left, pdf.y, { width, align: "center" });
      pdf.moveDown(0.7);

      for (const detail of content.details) {
        writeCenteredDetail(pdf, detail.label, detail.value, left, width);
      }

      pdf.moveDown(0.6);
      const dividerY = pdf.y;
      pdf
        .moveTo(left, dividerY)
        .lineTo(left + width, dividerY)
        .lineWidth(1.5)
        .strokeColor("#0d9488")
        .stroke();
      pdf.y = dividerY + 22;

      pdf
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#1e293b")
        .text("Date: ______________________________", { align: "right" });
      pdf.moveDown(1.2);
      pdf.text("To: __________________________________________________________");
      pdf.moveDown(0.8);
      pdf.font("Helvetica-Bold").text("Subject: _________________________________________________");
      pdf.moveDown(1.2);
      pdf.font("Helvetica").text("Dear Sir/Madam,");
      pdf.moveDown(3);
      pdf.text(" ");
      pdf.moveDown(3);
      pdf.text("Sincerely,");
      pdf.moveDown(2.2);
      pdf.font("Helvetica-Bold").text(content.signature);

      pdf.end();
    } catch (error) {
      reject(error);
    }
  });
}

function makeDetailTable(details) {
  const border = {
    style: BorderStyle.SINGLE,
    size: 3,
    color: "D8E1EA",
  };

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: [3000, 7466],
    rows: details.map(({ label, value }) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 3000, type: WidthType.DXA },
            children: [
              new Paragraph({
                children: [new TextRun({ text: `${label}:`, bold: true, color: "334155" })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 7466, type: WidthType.DXA },
            children: [new Paragraph({ text: value })],
          }),
        ],
      }),
    ),
    borders: {
      top: border,
      bottom: border,
      insideHorizontal: border,
      left: { ...border, color: "FFFFFF" },
      right: { ...border, color: "FFFFFF" },
      insideVertical: { ...border, color: "FFFFFF" },
    },
  });
}

async function renderDocx(content) {
  const children = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: content.businessName,
          bold: true,
          size: 36,
          color: "142D4E",
        }),
      ],
    }),
    makeDetailTable(content.details),
    new Paragraph({
      border: {
        bottom: { color: "0D9488", size: 12, style: BorderStyle.SINGLE },
      },
      spacing: { after: 220 },
      text: "",
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 320 },
      text: "Date: ______________________________",
    }),
    new Paragraph({
      spacing: { after: 160 },
      text: "To: __________________________________________________________",
    }),
    new Paragraph({
      spacing: { after: 320 },
      children: [
        new TextRun({ text: "Subject: ", bold: true }),
        new TextRun("_________________________________________________"),
      ],
    }),
    new Paragraph({ spacing: { after: 240 }, text: "Dear Sir/Madam," }),
    new Paragraph({ spacing: { after: 1440 }, text: " " }),
    new Paragraph({ spacing: { after: 220 }, text: "Sincerely," }),
    new Paragraph({
      children: [new TextRun({ text: content.signature, bold: true })],
    }),
  ];

  const document = new Document({
    creator: "SecureBiz",
    title: "Business Letterhead",
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 900, right: 720, bottom: 900, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(document);
}

async function generateDocument(template, format, mappedData) {
  const content = getLetterheadContent(template, mappedData);
  if (!content) return null;

  if (format === "PDF") return renderPdf(content);
  if (format === "DOCX") return renderDocx(content);
  return null;
}

function getContentType(format) {
  return CONTENT_TYPES[format] || null;
}

function createDownloadFilename(businessName, templateName, format) {
  const base = `${businessName}-${templateName}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 120);
  const extension = format.toLowerCase();
  return `${base || "business-document"}.${extension}`;
}

module.exports = {
  createDownloadFilename,
  generateDocument,
  getContentType,
  getSupportedFormats,
};
