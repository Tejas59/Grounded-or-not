import { BaseDocumentLoader } from "@langchain/core/document_loaders/base";
import { Document } from "@langchain/core/documents";
import type { LoadedPdf, PdfPage, TextRun } from "../types/pdf";

const CELL_GAP_EM = 1;
const LINE_SHIFT_EM = 0.5;
const WORD_GAP_EM = 0.1;

export class PdfError extends Error {}

export const looksLikePdf = (bytes: Buffer): boolean => bytes.subarray(0, 5).toString("latin1") === "%PDF-";

export const normalizePageText = (text: string): string =>
  text
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \f\v ]+/g, " ")
    .replace(/ *\t[ \t]*/g, "\t")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const separatorBetween = (prev: TextRun, next: TextRun): string => {
  const size = Math.max(prev.size, next.size, 1);
  if (Math.abs(next.y - prev.y) > LINE_SHIFT_EM * size) return "\n";
  const gap = next.x - (prev.x + prev.width);
  if (gap < -size) return "\n";
  if (gap >= CELL_GAP_EM * size) return "\t";
  if (gap > WORD_GAP_EM * size && !/\s$/.test(prev.str) && !/^\s/.test(next.str)) return " ";
  return "";
};

export const layoutText = (runs: TextRun[]): string => {
  let text = "";
  runs.forEach((run, i) => {
    const prev = runs[i - 1];
    text += (prev ? separatorBetween(prev, run) : "") + run.str;
  });
  return text;
};

const toPdfError = (err: unknown): PdfError => {
  if (err instanceof PdfError) return err;
  const { name = "", message = "" } = (err ?? {}) as { name?: string; message?: string };
  if (/password/i.test(name) || /password/i.test(message)) return new PdfError("This PDF is password-protected.");
  return new PdfError("This file could not be read as a PDF.");
};

class LayoutPdfLoader extends BaseDocumentLoader {
  constructor(
    private readonly bytes: Uint8Array,
    private readonly maxPages: number,
  ) {
    super();
  }

  async load(): Promise<Document[]> {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const pdf = await pdfjs.getDocument({
      data: this.bytes,
      useWorkerFetch: false,
      isEvalSupported: false,
      useSystemFonts: true,
      verbosity: 0,
    }).promise;
    try {
      if (pdf.numPages > this.maxPages) {
        throw new PdfError(`This PDF has ${pdf.numPages} pages; the limit is ${this.maxPages}.`);
      }
      const docs: Document[] = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const content = await page.getTextContent();
        const runs = content.items.flatMap((item): TextRun[] =>
          "str" in item && item.str.trim()
            ? [
                {
                  str: item.str,
                  x: item.transform[4],
                  y: item.transform[5],
                  width: item.width,
                  size: item.height || Math.abs(item.transform[3]),
                },
              ]
            : [],
        );
        page.cleanup();
        docs.push(
          new Document({
            pageContent: layoutText(runs),
            metadata: { loc: { pageNumber }, pdf: { totalPages: pdf.numPages } },
          }),
        );
      }
      return docs;
    } finally {
      await pdf.destroy();
    }
  }
}

export const loadPdf = async (bytes: Buffer, maxPages: number): Promise<LoadedPdf> => {
  let docs: Document[];
  try {
    docs = await new LayoutPdfLoader(new Uint8Array(bytes), maxPages).load();
  } catch (err) {
    throw toPdfError(err);
  }

  const pages: PdfPage[] = docs.map((d) => ({
    pageNumber: Number(d.metadata.loc?.pageNumber),
    text: normalizePageText(d.pageContent),
  }));
  return { pageCount: docs.length, pages: pages.filter((p) => p.text.length > 0) };
};
