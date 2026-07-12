import path from "node:path";
import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";

export class UnsupportedCvFormatError extends Error {}

export async function extractCvText(
  buffer: Buffer,
  mimetype: string,
  filename: string,
): Promise<string> {
  const ext = path.extname(filename).toLowerCase();

  if (mimetype === "application/pdf" || ext === ".pdf") {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return result.text.trim();
    } finally {
      await parser.destroy();
    }
  }

  if (
    mimetype ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    ext === ".docx"
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value.trim();
  }

  if (mimetype.startsWith("text/") || ext === ".txt") {
    return buffer.toString("utf-8").trim();
  }

  throw new UnsupportedCvFormatError(
    `Unsupported CV file type "${mimetype || ext}". Upload a PDF, DOCX, or plain text file.`,
  );
}
