import type { Types } from "mongoose";
import type { DOCUMENT_STATUSES } from "../modules/documents/document.model";

export interface DocumentSummary {
  id: string;
  title: string;
  status: (typeof DOCUMENT_STATUSES)[number];
  activeVersionNumber: number | null;
  pendingVersionNumber: number | null;
  pageCount: number | null;
  error: string | null;
  updatedAt: string;
}

export type DocRow = {
  _id: Types.ObjectId;
  title: string;
  status: DocumentSummary["status"];
  activeVersionId?: Types.ObjectId | null;
  pendingVersionId?: Types.ObjectId | null;
  error?: string | null;
  updatedAt: Date;
};

export interface UploadResult {
  summary: DocumentSummary;
  duplicate: boolean;
}
