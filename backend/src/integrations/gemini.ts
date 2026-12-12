import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env";
import type { DenseEmbedder } from "../modules/rag/types";

const BATCH = 100; // texts per embedContent request
const MAX_ATTEMPTS = 4;

let client: GoogleGenAI | null = null;
function gemini(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  client ??= new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  return client;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Retries rate limits and transient server errors with exponential backoff (1s, 2s, 4s). */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number }).status;
      const retryable = status === 429 || (status !== undefined && status >= 500);
      if (!retryable || attempt >= MAX_ATTEMPTS) throw err;
      await sleep(1000 * 2 ** (attempt - 1));
    }
  }
}

type TaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

async function embed(texts: string[], taskType: TaskType): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    const res = await withRetry(() =>
      gemini().models.embedContent({
        model: env.GEMINI_EMBEDDING_MODEL,
        contents: batch,
        // gemini-embedding-001 defaults to 3072 dims; the dense index is EMBEDDING_DIMENSIONS.
        config: { taskType, outputDimensionality: env.EMBEDDING_DIMENSIONS },
      }),
    );
    const vectors = (res.embeddings ?? []).map((e) => e.values ?? []);
    if (vectors.length !== batch.length) {
      throw new Error(`Gemini returned ${vectors.length} embeddings for ${batch.length} inputs`);
    }
    for (const v of vectors) {
      if (v.length !== env.EMBEDDING_DIMENSIONS) {
        throw new Error(`Gemini returned ${v.length} dims, index expects ${env.EMBEDDING_DIMENSIONS}`);
      }
      out.push(v);
    }
  }
  return out;
}

/** Document and query use different task types, as Gemini recommends for retrieval. */
export const geminiEmbedder: DenseEmbedder = {
  embedDocuments: (texts) => embed(texts, "RETRIEVAL_DOCUMENT"),
  embedQuery: async (text) => (await embed([text], "RETRIEVAL_QUERY"))[0]!,
};
