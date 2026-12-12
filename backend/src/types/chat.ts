import type { Types } from "mongoose";
import type { CitationSnapshot } from "./grounding";

export interface SessionDto {
  id: string;
  title: string;
  documentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface MessageDto {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: CitationSnapshot[];
  insufficientEvidence: boolean;
  redacted: boolean;
  createdAt: string;
}

export interface SessionRow {
  _id: Types.ObjectId;
  title: string;
  documentIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

type CitationRow = Omit<CitationSnapshot, "documentId"> & { documentId: Types.ObjectId };

export interface MessageRow {
  _id: Types.ObjectId;
  role: string;
  content: string;
  citations?: CitationRow[];
  insufficientEvidence?: boolean;
  redacted?: boolean;
  createdAt: Date;
}
