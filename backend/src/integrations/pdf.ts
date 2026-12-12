/** Page-by-page text extraction. Page i of the result is PDF page i + 1. */

export class PdfError extends Error {}

export interface ExtractedPdf {
  pageCount: number;
  pages: string[];
}

export function looksLikePdf(bytes: Buffer): boolean {
  return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
}

/** Collapses PDF layout whitespace while keeping paragraph breaks for the chunker. */
export function normalizePageText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractPages(bytes: Buffer, maxPages: number): Promise<ExtractedPdf> {
  // unpdf is ESM-only; a dynamic import keeps it loadable from this CommonJS build.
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
    await pdf.cleanup(); // free page resources; the document itself is garbage-collected
  }
}
