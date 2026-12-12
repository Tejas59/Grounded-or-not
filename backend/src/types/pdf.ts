export interface PdfPage {
  pageNumber: number;
  text: string;
}

export interface LoadedPdf {
  pageCount: number;
  pages: PdfPage[];
}
