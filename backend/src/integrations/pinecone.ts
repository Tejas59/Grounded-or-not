import { Pinecone } from "@pinecone-database/pinecone";
import { env } from "../config/env";
import type { Hit } from "../types/retrieval";
import type { ChunkMetadata, ChunkForIndexing, SparseVector } from "../types/pinecone";


const UPSERT_BATCH = 100;
const SPARSE_EMBED_BATCH = 96;
const SPARSE_MAX_TOKENS = 2048;
const DELETE_BATCH = 1000;

let client: Pinecone | null = null;
const pinecone = (): Pinecone => {
  if (!env.PINECONE_API_KEY) throw new Error("PINECONE_API_KEY is not set");
  client ??= new Pinecone({ apiKey: env.PINECONE_API_KEY });
  return client;
};

export const namespaceFor = (userId: string): string => {
  return userId;
};

const denseIndex = (userId: string) => {
  return pinecone().index<ChunkMetadata>({ name: env.PINECONE_DENSE_INDEX, namespace: namespaceFor(userId) });
};
const sparseIndex = (userId: string) => {
  return pinecone().index<ChunkMetadata>({ name: env.PINECONE_SPARSE_INDEX, namespace: namespaceFor(userId) });
};

const batches = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

const metadataOf = (c: ChunkForIndexing): ChunkMetadata => ({
  documentId: c.documentId,
  versionId: c.versionId,
  pageNumber: c.pageNumber,
});

const versionFilter = (versionIds: string[]) => ({ versionId: { $in: versionIds } });

const embedSparse = async (texts: string[], inputType: "passage" | "query"): Promise<SparseVector[]> => {
  const res = await pinecone().inference.embed({
    model: env.PINECONE_SPARSE_MODEL,
    inputs: texts,
    parameters: {
      input_type: inputType,
      truncate: "END",
      max_tokens_per_sequence: SPARSE_MAX_TOKENS,
    } as unknown as Record<string, string>,
  });
  return res.data.map((e) =>
    e.vectorType === "sparse" ? { indices: e.sparseIndices, values: e.sparseValues } : { indices: [], values: [] },
  );
};

export const upsertChunks = async (userId: string, chunks: ChunkForIndexing[], denseVectors: number[][]) => {
  if (chunks.length !== denseVectors.length) throw new Error("chunks and denseVectors length mismatch");

  const dense = denseIndex(userId);
  const denseRecords = chunks.map((c, i) => ({ id: c.id, values: denseVectors[i]!, metadata: metadataOf(c) }));
  for (const batch of batches(denseRecords, UPSERT_BATCH)) await dense.upsert({ records: batch });

  if (!env.HYBRID_SEARCH) return;
  const sparse = sparseIndex(userId);
  for (const group of batches(chunks, SPARSE_EMBED_BATCH)) {
    const vectors = await embedSparse(group.map((c) => c.text), "passage");
    const records = group
      .map((c, i) => ({ id: c.id, sparseValues: vectors[i]!, metadata: metadataOf(c) }))
      .filter((r) => r.sparseValues.indices.length > 0);
    for (const batch of batches(records, UPSERT_BATCH)) if (batch.length) await sparse.upsert({ records: batch });
  }
};

export const queryDense = async (userId: string, vector: number[], versionIds: string[], topK: number): Promise<Hit[]> => {
  if (versionIds.length === 0) return [];
  const res = await denseIndex(userId).query({ vector, topK, filter: versionFilter(versionIds) });
  return res.matches.map((m) => ({ id: m.id, score: m.score ?? 0 }));
};

export const querySparse = async (userId: string, text: string, versionIds: string[], topK: number): Promise<Hit[]> => {
  if (versionIds.length === 0) return [];
  const [sparseVector] = await embedSparse([text], "query");
  if (!sparseVector || sparseVector.indices.length === 0) return [];
  const res = await sparseIndex(userId).query({
    sparseVector,
    topK,
    filter: versionFilter(versionIds),
  } as unknown as Parameters<ReturnType<typeof sparseIndex>["query"]>[0]);
  return res.matches.map((m) => ({ id: m.id, score: m.score ?? 0 }));
};

export const deleteChunks = async (userId: string, ids: string[]) => {
  const targets = env.HYBRID_SEARCH ? [denseIndex(userId), sparseIndex(userId)] : [denseIndex(userId)];
  for (const index of targets) {
    for (const batch of batches(ids, DELETE_BATCH)) {
      await index.deleteMany({ ids: batch }).catch(ignoreNotFound);
    }
  }
};

const ignoreNotFound = (err: { name?: string }) => {
  if (err?.name !== "PineconeNotFoundError") throw err;
};

export const deleteUserVectors = async (userId: string) => {
  const pc = pinecone();
  const names = env.HYBRID_SEARCH ? [env.PINECONE_DENSE_INDEX, env.PINECONE_SPARSE_INDEX] : [env.PINECONE_DENSE_INDEX];
  for (const name of names) {
    await pc.index({ name }).deleteNamespace(namespaceFor(userId)).catch(ignoreNotFound);
  }
};
