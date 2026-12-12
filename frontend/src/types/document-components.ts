import type { DocumentStatus, DocumentSummary } from "./documents";

export interface DocumentListProps {
  documents: DocumentSummary[];
}

export interface StatusBadgeProps {
  status: DocumentStatus;
}

export interface UploadDropzoneProps {
  existingIds: Set<string>;
  onUploaded: (doc: DocumentSummary) => void;
}

export interface UploadNotice {
  kind: "error" | "info";
  text: string;
}
