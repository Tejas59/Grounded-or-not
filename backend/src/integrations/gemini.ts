import { GoogleGenAI, type Schema } from "@google/genai";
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

const MAX_SERVER_WAIT_MS = 20_000;

/** Gemini 429s carry RetryInfo like "retryDelay":"17s"; waiting that long usually succeeds. */
function serverRetryDelayMs(err: unknown): number | null {
  const m = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(err instanceof Error ? err.message : "");
  return m ? Math.ceil(Number(m[1]) * 1000) : null;
}

/**
 * Retries rate limits and transient server errors: exponential backoff (1s, 2s, 4s), or the
 * server's suggested delay for a 429 when it is short enough to wait inside a request.
 */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number }).status;
      const retryable = status === 429 || (status !== undefined && status >= 500);
      if (!retryable || attempt >= MAX_ATTEMPTS) throw err;
      const suggested = status === 429 ? serverRetryDelayMs(err) : null;
      if (suggested !== null && suggested > MAX_SERVER_WAIT_MS) throw err; // quota window too long to wait out
      await sleep(suggested ?? 1000 * 2 ** (attempt - 1));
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

// --- generation -----------------------------------------------------------------

export class AiUnavailableError extends Error {
  constructor(message: string, public readonly rateLimited = false) {
    super(message);
  }
}

function toAiError(err: unknown): AiUnavailableError {
  const message = err instanceof Error ? err.message : String(err);
  return new AiUnavailableError(message, (err as { status?: number }).status === 429);
}

/** Structured output: Gemini is constrained to the JSON schema, then we parse it. */
export async function generateJson<T>(opts: {
  system: string;
  prompt: string;
  schema: Schema;
  temperature?: number;
}): Promise<T> {
  try {
    const res = await withRetry(() =>
      gemini().models.generateContent({
        model: env.GEMINI_CHAT_MODEL,
        contents: opts.prompt,
        config: {
          systemInstruction: opts.system,
          responseMimeType: "application/json",
          responseSchema: opts.schema,
          temperature: opts.temperature ?? 0.2,
        },
      }),
    );
    if (!res.text) throw new Error("empty response");
    return JSON.parse(res.text) as T;
  } catch (err) {
    throw toAiError(err);
  }
}

export async function generateText(opts: { system: string; prompt: string; temperature?: number }): Promise<string> {
  try {
    const res = await withRetry(() =>
      gemini().models.generateContent({
        model: env.GEMINI_CHAT_MODEL,
        contents: opts.prompt,
        config: { systemInstruction: opts.system, temperature: opts.temperature ?? 0 },
      }),
    );
    return (res.text ?? "").trim();
  } catch (err) {
    throw toAiError(err);
  }
}
