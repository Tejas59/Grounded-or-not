import type { ExtractedPdf } from "../types/pdf";

export class PdfError extends Error {}

export const looksLikePdf = (bytes: Buffer): boolean => {
  return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
};

export const normalizePageText = (text: string): string => {
  return text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

export const extractPages = async (bytes: Buffer, maxPages: number): Promise<ExtractedPdf> => {
  const { getDocumentProxy, extractText } = await import("unpdf");

  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes));
  } catch (err) {
    const name = (err as { name?: string }).name;
    if (name === "PasswordException") throw new PdfError("This PDF is password-protected.");
    throw new PdfError("This file could not be read as a PDF.");
  }

  try {
    if (pdf.numPages > maxPages) {
      throw new PdfError(`This PDF has ${pdf.numPages} pages; the limit is ${maxPages}.`);
    }
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    return { pageCount: totalPages, pages: text.map(normalizePageText) };
  } finally {
    await pdf.cleanup();
  }
};
