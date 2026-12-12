import {
  ChatGoogleGenerativeAI,
  GoogleGenerativeAIEmbeddings,
  type GoogleGenerativeAIEmbeddingsParams,
} from "@langchain/google-genai";
import { env } from "../config/env";

const BATCH = 100;
const MAX_ATTEMPTS = 4;
const MAX_TOTAL_WAIT_MS = 20_000;

type TaskType = NonNullable<GoogleGenerativeAIEmbeddingsParams["taskType"]>;

const requireKey = (): string => {
  if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
  return env.GEMINI_API_KEY;
};

const embeddingsFor = (taskType: TaskType) => {
  let model: GoogleGenerativeAIEmbeddings | null = null;
  return () =>
    (model ??= new GoogleGenerativeAIEmbeddings({
      apiKey: requireKey(),
      model: env.GEMINI_EMBEDDING_MODEL,
      taskType,
      outputDimensionality: env.EMBEDDING_DIMENSIONS,
      stripNewLines: false,
      maxRetries: 0,
    }));
};

const documentEmbeddings = embeddingsFor("RETRIEVAL_DOCUMENT" as TaskType);
const queryEmbeddings = embeddingsFor("RETRIEVAL_QUERY" as TaskType);

let answerModel: ChatGoogleGenerativeAI | null = null;
let fastModel: ChatGoogleGenerativeAI | null = null;

export const chatModel = (): ChatGoogleGenerativeAI =>
  (answerModel ??= new ChatGoogleGenerativeAI({
    apiKey: requireKey(),
    model: env.GEMINI_CHAT_MODEL,
    temperature: 0.2,
    maxRetries: 0,
  }));

export const fastChatModel = (): ChatGoogleGenerativeAI =>
  (fastModel ??= new ChatGoogleGenerativeAI({
    apiKey: requireKey(),
    model: env.GEMINI_CHAT_MODEL,
    temperature: 0,
    maxRetries: 0,
    thinkingConfig: { thinkingLevel: "LOW" },
  }));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const serverRetryDelayMs = (err: unknown): number | null => {
  const details = (err as { errorDetails?: { retryDelay?: string }[] } | null)?.errorDetails;
  const fromDetails = Array.isArray(details) ? details.find((d) => typeof d?.retryDelay === "string")?.retryDelay : undefined;
  const raw = fromDetails ?? /"?retryDelay"?\s*:\s*"(\d+(?:\.\d+)?s)"/.exec(err instanceof Error ? err.message : "")?.[1];
  const seconds = raw ? Number.parseFloat(raw) : Number.NaN;
  return Number.isFinite(seconds) ? Math.ceil(seconds * 1000) : null;
};

class EmptyEmbeddingError extends Error {
  readonly status = 503;
}

export const withRetry = async <T>(fn: () => Promise<T>): Promise<T> => {
  let waited = 0;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number }).status;
      const retryable = status === 429 || (status !== undefined && status >= 500);
      if (!retryable || attempt >= MAX_ATTEMPTS) throw err;
      const delay = (status === 429 ? serverRetryDelayMs(err) : null) ?? 1000 * 2 ** (attempt - 1);
      if (waited + delay > MAX_TOTAL_WAIT_MS) throw err;
      waited += delay;
      await sleep(delay);
    }
  }
};

const checkVectors = (vectors: number[][], expected: number): number[][] => {
  if (vectors.length !== expected) throw new Error(`Gemini returned ${vectors.length} embeddings for ${expected} inputs`);
  for (const v of vectors) {
    if (v.length === 0) throw new EmptyEmbeddingError("Gemini returned an empty embedding");
    if (v.length !== env.EMBEDDING_DIMENSIONS) {
      throw new Error(`Gemini returned ${v.length} dims, index expects ${env.EMBEDDING_DIMENSIONS}`);
    }
  }
  return vectors;
};

export const embedDocuments = async (texts: string[]): Promise<number[][]> => {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    out.push(...(await withRetry(async () => checkVectors(await documentEmbeddings().embedDocuments(batch), batch.length))));
  }
  return out;
};

export const embedQuery = async (text: string): Promise<number[]> =>
  (await withRetry(async () => checkVectors([await queryEmbeddings().embedQuery(text)], 1)))[0]!;

export class AiUnavailableError extends Error {
  constructor(public readonly rateLimited = false) {
    super("AI service is unavailable");
  }
}

export const callModel = async <T>(fn: () => Promise<T>): Promise<T> => {
  try {
    return await withRetry(fn);
  } catch (err) {
    console.error("Gemini call failed:", (err as { status?: number }).status ?? "", err instanceof Error ? err.message.slice(0, 300) : err);
    throw new AiUnavailableError((err as { status?: number } | null | undefined)?.status === 429);
  }
};
