import PDFDocument from "pdfkit";
import { DENSITY_PRESETS, SPACING_SQUEEZE_FACTORS, scaleSpacing, type DensityPreset } from "./density-presets.js";
import { renderResumeDoc } from "./render.js";
import type { ResumeDocumentData } from "./types.js";

function renderWithPreset(
  data: ResumeDocumentData,
  preset: DensityPreset,
): Promise<{ buffer: Buffer; pageCount: number }> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: preset.margin, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => {
      resolve({
        buffer: Buffer.concat(chunks),
        pageCount: doc.bufferedPageRange().count,
      });
    });
    doc.on("error", reject);
    renderResumeDoc(doc, data, preset);
    doc.end();
  });
}

const MAX_RESUME_PDF_PAGES = 2;

// Renders a resume to PDF bytes, always at most MAX_RESUME_PDF_PAGES pages.
// Tries progressively denser font/margin presets first; only once those are
// exhausted does it squeeze line spacing further as a last resort (font and
// margin stay at their readability floor). Falls back to the densest
// available render if nothing fits — still human-readable, just tight.
export async function generateResumePdf(data: ResumeDocumentData): Promise<Buffer> {
  let rendered = await renderWithPreset(data, DENSITY_PRESETS[0]);
  for (let i = 1; i < DENSITY_PRESETS.length && rendered.pageCount > MAX_RESUME_PDF_PAGES; i++) {
    rendered = await renderWithPreset(data, DENSITY_PRESETS[i]);
  }

  if (rendered.pageCount > MAX_RESUME_PDF_PAGES) {
    const floorPreset = DENSITY_PRESETS[DENSITY_PRESETS.length - 1];
    for (
      let i = 0;
      i < SPACING_SQUEEZE_FACTORS.length && rendered.pageCount > MAX_RESUME_PDF_PAGES;
      i++
    ) {
      rendered = await renderWithPreset(data, scaleSpacing(floorPreset, SPACING_SQUEEZE_FACTORS[i]));
    }
  }

  return rendered.buffer;
}
