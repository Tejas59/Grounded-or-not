// API shapes shared with the backend. Keep in sync with backend/src/modules/*/*.service.ts DTOs.

export type DocumentStatus = "PROCESSING" | "READY" | "FAILED" | "DELETING";

export interface User {
  id: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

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

export interface Citation {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
  excerpt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  insufficientEvidence: boolean;
  createdAt: string;
}

/** documentIds empty = the chat searches all of the user's documents. */
export interface ChatSession {
  id: string;
  title: string;
  documentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SendMessageResponse {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
}
