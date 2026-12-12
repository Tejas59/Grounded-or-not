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
  redacted: boolean;
  createdAt: string;
}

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

export interface PendingQuestion {
  sessionId: string | null;
  question: string;
}

export interface ChatError {
  sessionId: string | null;
  text: string;
  retry?: string;
}
