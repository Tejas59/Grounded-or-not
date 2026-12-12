import { WebPDFLoader } from "@langchain/community/document_loaders/web/pdf";
import type { Document } from "@langchain/core/documents";
import type { LoadedPdf, PdfPage } from "../types/pdf";

export class PdfError extends Error {}

export const looksLikePdf = (bytes: Buffer): boolean => bytes.subarray(0, 5).toString("latin1") === "%PDF-";

export const normalizePageText = (text: string): string =>
  text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const toPdfError = (err: unknown): PdfError => {
  const { name = "", message = "" } = (err ?? {}) as { name?: string; message?: string };
  if (/password/i.test(name) || /password/i.test(message)) return new PdfError("This PDF is password-protected.");
  return new PdfError("This file could not be read as a PDF.");
};

export const loadPdf = async (bytes: Buffer, maxPages: number): Promise<LoadedPdf> => {
  let docs: Document[];
  try {
    docs = await new WebPDFLoader(new Blob([new Uint8Array(bytes)]), { splitPages: true }).load();
  } catch (err) {
    throw toPdfError(err);
  }

  const pageCount = Number(docs[0]?.metadata.pdf?.totalPages ?? 0);
  if (pageCount > maxPages) throw new PdfError(`This PDF has ${pageCount} pages; the limit is ${maxPages}.`);

  const pages: PdfPage[] = docs.map((d) => ({
    pageNumber: Number(d.metadata.loc?.pageNumber),
    text: normalizePageText(d.pageContent),
  }));
  if (pages.some((p) => !Number.isInteger(p.pageNumber) || p.pageNumber < 1)) {
    throw new Error("PDF loader returned a page without a page number");
  }
  return { pageCount, pages: pages.filter((p) => p.text.length > 0) };
};
