export interface EvidenceChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
  text: string;
}

export interface ModelAnswer {
  answer: string;
  citations: string[];
  insufficientEvidence: boolean;
}

export interface CitationSnapshot {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionNumber: number;
  pageNumber: number;
  excerpt: string;
}

export interface FinalAnswer {
  answer: string;
  citations: CitationSnapshot[];
  insufficientEvidence: boolean;
}
