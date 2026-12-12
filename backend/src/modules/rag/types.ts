export interface SearchScope {
  userId: string;
  activeVersionIds: string[];
}

export interface Hit {
  id: string;
  score: number;
}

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
