import type { DocumentStatus, DocumentSummary } from "./documents";

export interface DocumentListProps {
  documents: DocumentSummary[];
  busyIds: Set<string>;
  onDelete: (doc: DocumentSummary) => void;
  onNewVersion: (doc: DocumentSummary, file: File) => void;
}

export interface NewVersionButtonProps {
  doc: DocumentSummary;
  disabled: boolean;
  onSelect: (file: File) => void;
}

export interface StatusBadgeStyle {
  label: string;
  variant: "outline" | "secondary" | "destructive";
  className?: string;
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

export interface VersionUpload {
  documentId: string;
  title: string;
  versionNumber: number;
}
