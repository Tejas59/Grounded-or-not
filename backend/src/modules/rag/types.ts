// Contracts for the retrieval pipeline. Providers live behind these adapters.

export interface SearchScope {
  userId: string; // from the verified JWT, used as the Pinecone namespace
  activeVersionIds: string[]; // never search when empty
}

export interface Hit {
  id: string; // chunk id
  score: number;
}

export interface Retriever {
  search(query: string, scope: SearchScope, limit: number): Promise<Hit[]>;
}

export interface Answer {
  answer: string;
  citationIds: string[];
  insufficientEvidence: boolean;
}
