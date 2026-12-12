export type DocumentStatus = "PROCESSING" | "READY" | "FAILED" | "DELETING";

export interface DocumentSummary {
  id: string;
  title: string;
  status: DocumentStatus;
  activeVersionNumber: number | null;
  pendingVersionNumber: number | null;
  pageCount: number | null;
  error: string | null;
  updatedAt: string;
}

export type DocumentListResult =
  | { documents: DocumentSummary[]; error: null }
  | { documents: null; error: string };
