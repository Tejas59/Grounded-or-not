export interface SearchScope {
  userId: string;
  activeVersionIds: string[];
}

export interface Hit {
  id: string;
  score: number;
}

export interface ChunkDocumentMetadata extends Record<string, unknown> {
  chunkId: string;
  documentId: string;
  versionId: string;
  pageNumber: number;
  score: number;
}
