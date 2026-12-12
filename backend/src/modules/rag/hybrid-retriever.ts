import { Document } from "@langchain/core/documents";
import { BaseRetriever, type BaseRetrieverInput } from "@langchain/core/retrievers";
import { env } from "../../config/env";
import { AiUnavailableError, embedQuery } from "../../integrations/gemini";
import { queryDense, querySparse } from "../../integrations/pinecone";
import { Chunk } from "../documents/document.model";
import { rrf } from "./rrf";
import type { ChunkDocumentMetadata, Hit, SearchScope } from "../../types/retrieval";

const CANDIDATES_PER_INDEX = 40;

export class HybridRetriever extends BaseRetriever<ChunkDocumentMetadata> {
  lc_namespace = ["docuchat", "retrievers", "hybrid"];

  private readonly scope: SearchScope;
  private readonly k: number;

  constructor(fields: { scope: SearchScope; k: number } & BaseRetrieverInput) {
    super(fields);
    this.scope = fields.scope;
    this.k = fields.k;
  }

  async _getRelevantDocuments(query: string): Promise<Document<ChunkDocumentMetadata>[]> {
    const { userId, activeVersionIds } = this.scope;
    if (activeVersionIds.length === 0) return [];

    const densePromise = embedQuery(query).then((vector) =>
      queryDense(userId, vector, activeVersionIds, CANDIDATES_PER_INDEX),
    );
    const sparsePromise = env.HYBRID_SEARCH
      ? querySparse(userId, query, activeVersionIds, CANDIDATES_PER_INDEX)
      : Promise.resolve<Hit[]>([]);

    const [dense, sparse] = await Promise.allSettled([densePromise, sparsePromise]);
    if (dense.status === "rejected") {
      if (dense.reason instanceof AiUnavailableError) throw dense.reason;
      console.error("Dense search failed");
      throw new AiUnavailableError();
    }
    if (sparse.status === "rejected") console.warn("Sparse search failed; using dense results only");

    const lists = [dense.value.map((h) => h.id)];
    if (sparse.status === "fulfilled" && sparse.value.length) lists.push(sparse.value.map((h) => h.id));
    const fused = rrf(lists).slice(0, this.k);

    const rows = await Chunk.find(
      { _id: { $in: fused.map((h) => h.id) }, userId, versionId: { $in: activeVersionIds } },
      { text: 1, documentId: 1, versionId: 1, pageNumber: 1 },
    ).lean();
    const rowById = new Map(rows.map((r) => [String(r._id), r]));

    return fused.flatMap(({ id, score }) => {
      const row = rowById.get(id);
      if (!row) return [];
      return [
        new Document<ChunkDocumentMetadata>({
          id,
          pageContent: row.text,
          metadata: {
            chunkId: id,
            documentId: String(row.documentId),
            versionId: String(row.versionId),
            pageNumber: row.pageNumber,
            score,
          },
        }),
      ];
    });
  }
}
