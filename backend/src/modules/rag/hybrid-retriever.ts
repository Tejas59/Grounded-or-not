import { env } from "../../config/env";
import { queryDense, querySparse } from "../../integrations/pinecone";
import { rrf } from "./rrf";
import type { DenseEmbedder, Hit, Retriever, SearchScope } from "./types";

const CANDIDATES_PER_INDEX = 40;

/**
 * Dense + sparse retrieval fused with RRF. Both queries run in parallel in the user's
 * namespace, filtered to their active versions. If the sparse side fails, answers still
 * come from dense results instead of the whole request failing.
 */
export class HybridRetriever implements Retriever {
  constructor(private readonly embedder: DenseEmbedder) {}

  async search(query: string, scope: SearchScope, limit: number): Promise<Hit[]> {
    if (scope.activeVersionIds.length === 0) return [];

    const densePromise = this.embedder
      .embedQuery(query)
      .then((vector) => queryDense(scope.userId, vector, scope.activeVersionIds, CANDIDATES_PER_INDEX));
    const sparsePromise = env.HYBRID_SEARCH
      ? querySparse(scope.userId, query, scope.activeVersionIds, CANDIDATES_PER_INDEX)
      : Promise.resolve<Hit[]>([]);

    const [dense, sparse] = await Promise.allSettled([densePromise, sparsePromise]);
    if (dense.status === "rejected") throw dense.reason;
    if (sparse.status === "rejected") console.warn("Sparse search failed; using dense results only:", sparse.reason);

    const lists = [dense.value.map((h) => h.id)];
    if (sparse.status === "fulfilled" && sparse.value.length) lists.push(sparse.value.map((h) => h.id));
    return rrf(lists).slice(0, limit);
  }
}
