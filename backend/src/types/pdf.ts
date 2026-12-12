export interface PdfPage {
  pageNumber: number;
  text: string;
}

export interface LoadedPdf {
  pageCount: number;
  pages: PdfPage[];
}

export interface TextRun {
  str: string;
  x: number;
  y: number;
  width: number;
  size: number;
}
