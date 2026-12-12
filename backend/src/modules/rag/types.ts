// Contracts for the retrieval pipeline. Providers live behind these adapters.

export interface SearchScope {
  userId: string; // from the verified JWT, used as the Pinecone namespace
  activeVersionIds: string[]; // never search when empty
}

export interface Hit {
  id: string; // chunk id
  score: number;
}

/** Produces dense vectors; must return EMBEDDING_DIMENSIONS values to match the dense index. */
export interface DenseEmbedder {
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

export interface Retriever {
  search(query: string, scope: SearchScope, limit: number): Promise<Hit[]>;
}

export interface Answer {
  answer: string;
  citationIds: string[];
  insufficientEvidence: boolean;
}
