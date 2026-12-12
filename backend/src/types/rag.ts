export interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ScopedDocument {
  documentId: string;
  title: string;
  versionId: string;
  versionNumber: number;
}
