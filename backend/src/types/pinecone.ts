import type { RecordMetadata } from "@pinecone-database/pinecone";

export interface ChunkMetadata extends RecordMetadata {
  documentId: string;
  versionId: string;
  pageNumber: number;
}

export interface ChunkForIndexing extends ChunkMetadata {
  id: string;
  text: string;
}

export type SparseVector = { indices: number[]; values: number[] };
