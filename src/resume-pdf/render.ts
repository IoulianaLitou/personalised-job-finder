import type { DensityPreset } from "./density-presets.js";
import type { ResumeDocumentData } from "./types.js";

// Section headings that read as prose rather than a list of items — kept as
// a plain paragraph (no bullet glyph) rather than run through writeBullets.
const PARAGRAPH_SECTION_RE = /^(summary|profile|objective|about)\b/i;

// Renders bullets in an indented column with proper hanging-wrap (pdfkit's
// own `indent` option only indents a paragraph's first line, so a long
// bullet that wraps would fall back to the page margin on line two).
// Indented enough (18pt) to read as clearly subordinate to the job title
// above it, which sits at the section's left margin.
function writeBullets(
  doc: PDFKit.PDFDocument,
  bullets: string[],
  preset: DensityPreset,
  indent = 18,
) {
  const originalMargin = doc.page.margins.left;
  doc.page.margins.left = originalMargin + indent;
  doc.x = doc.page.margins.left;
  for (const bullet of bullets) {
    doc.text(`•  ${bullet}`, {
      width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
    });
    doc.moveDown(preset.bulletGap);
  }
  doc.page.margins.left = originalMargin;
  doc.x = originalMargin;
}

export function renderResumeDoc(
  doc: PDFKit.PDFDocument,
  data: ResumeDocumentData,
  preset: DensityPreset,
) {
  const pageRight = doc.page.width - doc.page.margins.right;

  doc.font("Helvetica-Bold").fontSize(preset.nameSize).fillColor("#1a1a2e").text(data.name);
  if (data.contactLine) {
    doc.moveDown(0.2);
    doc
      .font("Helvetica")
      .fontSize(preset.contactSize)
      .fillColor("#555555")
      .text(data.contactLine);
  }
  doc.fillColor("#000000");

  for (const section of data.sections) {
    doc.moveDown(preset.sectionGap);
    doc
      .font("Helvetica-Bold")
      .fontSize(preset.sectionSize)
      .fillColor("#1a1a2e")
      .text(section.heading.toUpperCase(), { characterSpacing: 0.6 });
    doc
      .strokeColor("#cccccc")
      .lineWidth(0.75)
      .moveTo(doc.page.margins.left, doc.y + 2)
      .lineTo(pageRight, doc.y + 2)
      .stroke();
    doc.moveDown(preset.entryGap);
    doc.fillColor("#000000");

    for (const entry of section.entries) {
      // Row 1: bold title on the left, date range right-aligned on the same
      // line. Row 2: organization — location in muted gray. Title and
      // organization are deliberately on different lines with different
      // weights/colors so they read as two distinct pieces of information
      // rather than one run-on label.
      const rowStartY = doc.y;
      const fullWidth = pageRight - doc.page.margins.left;
      doc
        .font("Helvetica-Bold")
        .fontSize(preset.entryTitleSize)
        .fillColor("#000000")
        .text(entry.title, doc.page.margins.left, rowStartY, {
          width: entry.dates ? fullWidth * 0.65 : fullWidth,
        });
      const afterTitleY = doc.y;

      if (entry.dates) {
        doc
          .font("Helvetica")
          .fontSize(preset.metaSize)
          .fillColor("#555555")
          .text(entry.dates, doc.page.margins.left, rowStartY, {
            width: fullWidth,
            align: "right",
          });
      }
      doc.y = Math.max(afterTitleY, doc.y);
      doc.x = doc.page.margins.left;
      doc.fillColor("#000000");

      const orgLocation = [entry.organization, entry.location]
        .filter(Boolean)
        .join("  —  ");
      if (orgLocation) {
        doc
          .font("Helvetica")
          .fontSize(preset.metaSize)
          .fillColor("#555555")
          .text(orgLocation, { width: fullWidth });
        doc.fillColor("#000000");
      }

      if (entry.bullets.length) {
        doc.moveDown(preset.bulletGap);
        doc.font("Helvetica").fontSize(preset.bodySize);
        writeBullets(doc, entry.bullets, preset);
      }
      doc.moveDown(preset.entryGap);
    }

    if (section.bullets.length) {
      doc.font("Helvetica").fontSize(preset.bodySize).fillColor("#000000");
      if (PARAGRAPH_SECTION_RE.test(section.heading)) {
        doc.text(section.bullets.join(" "), {
          width: pageRight - doc.page.margins.left,
        });
        doc.moveDown(preset.entryGap);
      } else {
        writeBullets(doc, section.bullets, preset);
      }
    }
  }
}
