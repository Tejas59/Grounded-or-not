import { env } from "../../config/env";
import { queryDense, querySparse } from "../../integrations/pinecone";
import { rrf } from "./rrf";
import type { DenseEmbedder, Hit, Retriever } from "../../types/retrieval";

const CANDIDATES_PER_INDEX = 40;

export const createHybridRetriever = (embedder: DenseEmbedder): Retriever => ({
  search: async (query, scope, limit) => {
    if (scope.activeVersionIds.length === 0) return [];

    const densePromise = embedder
      .embedQuery(query)
      .then((vector) => queryDense(scope.userId, vector, scope.activeVersionIds, CANDIDATES_PER_INDEX));
    const sparsePromise = env.HYBRID_SEARCH
      ? querySparse(scope.userId, query, scope.activeVersionIds, CANDIDATES_PER_INDEX)
      : Promise.resolve<Hit[]>([]);

    const [dense, sparse] = await Promise.allSettled([densePromise, sparsePromise]);
    if (dense.status === "rejected") throw dense.reason;
    if (sparse.status === "rejected") console.warn("Sparse search failed; using dense results only");

    const lists = [dense.value.map((h) => h.id)];
    if (sparse.status === "fulfilled" && sparse.value.length) lists.push(sparse.value.map((h) => h.id));
    return rrf(lists).slice(0, limit);
  },
});
