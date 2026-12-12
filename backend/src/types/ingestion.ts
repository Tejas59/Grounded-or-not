export interface IngestJob {
  userId: string;
  documentId: string;
  versionId: string;
  bytes: Buffer;
}
