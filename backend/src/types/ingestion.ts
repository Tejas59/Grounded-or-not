export interface IngestJob {
  userId: string;
  documentId: string;
  versionId: string;
  bytes: Buffer;
}

export interface IndexedVersion {
  pageCount: number;
  chunkCount: number;
}
