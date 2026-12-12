import { Type, type Schema } from "@google/genai";
import { Types } from "mongoose";
import { generateJson, generateText, geminiEmbedder } from "../../integrations/gemini";
import { Chunk, DocumentModel, DocumentVersion } from "../documents/document.model";
import {
  buildSourcesBlock,
  finalizeAnswer,
  SYSTEM_INSTRUCTION,
  type EvidenceChunk,
  type FinalAnswer,
  type ModelAnswer,
} from "./grounding";
import { HybridRetriever } from "./hybrid-retriever";

const FUSED_CANDIDATES = 20; // after RRF
const MAX_EVIDENCE = 6; // chunks sent to the model
const EVIDENCE_CHAR_BUDGET = 12_000; // ~3k tokens of sources
const HISTORY_TURNS = 6; // messages of context for follow-ups

const retriever = new HybridRetriever(geminiEmbedder);

export interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

interface ScopedDocument {
  documentId: string;
  title: string;
  versionId: string;
  versionNumber: number;
}

/**
 * Documents this question may search: the user's own, not being deleted, with an active
 * (fully indexed) version, and limited to the session's selection when it has one.
 */
export async function resolveScope(userId: string, documentIds: Types.ObjectId[]): Promise<ScopedDocument[]> {
  const docs = await DocumentModel.find(
    {
      userId,
      status: { $ne: "DELETING" },
      activeVersionId: { $ne: null },
      ...(documentIds.length ? { _id: { $in: documentIds } } : {}),
    },
    { title: 1, activeVersionId: 1 },
  ).lean();
  const versions = await DocumentVersion.find(
    { _id: { $in: docs.map((d) => d.activeVersionId) }, userId, status: "READY" },
    { versionNumber: 1 },
  ).lean();
  const numberOf = new Map(versions.map((v) => [String(v._id), v.versionNumber]));
  return docs
    .filter((d) => numberOf.has(String(d.activeVersionId)))
    .map((d) => ({
      documentId: String(d._id),
      title: d.title,
      versionId: String(d.activeVersionId),
      versionNumber: numberOf.get(String(d.activeVersionId))!,
    }));
}

const REWRITE_SYSTEM = `Rewrite the user's latest message as one standalone search query for their documents, using the conversation for context (resolve "it", "that", "the second one", etc.).
Keep names, numbers, units, model numbers and codes exactly as written. Output only the query, nothing else.`;

/** Follow-ups like "and for the TX-900?" need context to retrieve anything useful. */
async function standaloneQuery(question: string, history: HistoryTurn[]): Promise<string> {
  if (history.length === 0) return question;
  const convo = history.map((t) => `${t.role}: ${t.content.slice(0, 600)}`).join("\n");
  try {
    const q = await generateText({ system: REWRITE_SYSTEM, prompt: `${convo}\nuser: ${question}` });
    return q && q.length < 500 ? q : question;
  } catch {
    return question; // retrieval with the raw question beats failing the whole answer
  }
}

const ANSWER_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    answer: { type: Type.STRING, description: "The answer with [S#] citation markers." },
    citations: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Source ids used, e.g. S1." },
    insufficientEvidence: { type: Type.BOOLEAN },
  },
  required: ["answer", "citations", "insufficientEvidence"],
};

export async function answerQuestion(
  userId: string,
  documentIds: Types.ObjectId[],
  question: string,
  history: HistoryTurn[],
): Promise<FinalAnswer & { scopeEmpty: boolean }> {
  const scope = await resolveScope(userId, documentIds);
  if (scope.length === 0) {
    return {
      answer: documentIds.length
        ? "The documents in this chat are no longer available. Start a new chat with your current documents."
        : "You don't have any ready documents yet. Upload a PDF on the Documents page first.",
      citations: [],
      insufficientEvidence: true,
      scopeEmpty: true,
    };
  }

  const recent = history.slice(-HISTORY_TURNS);
  const query = await standaloneQuery(question, recent);
  const activeVersionIds = scope.map((d) => d.versionId);
  const hits = await retriever.search(query, { userId, activeVersionIds }, FUSED_CANDIDATES);

  // Re-check every hit in Mongo: owner + active version. Pinecone is never trusted for auth.
  const rows = await Chunk.find(
    { _id: { $in: hits.map((h) => h.id) }, userId, versionId: { $in: activeVersionIds } },
    { text: 1, documentId: 1, versionId: 1, pageNumber: 1 },
  ).lean();
  const rowById = new Map(rows.map((r) => [String(r._id), r]));
  const docByVersion = new Map(scope.map((d) => [d.versionId, d]));

  const evidence: EvidenceChunk[] = [];
  let chars = 0;
  for (const hit of hits) {
    const row = rowById.get(hit.id);
    const doc = row && docByVersion.get(String(row.versionId));
    if (!row || !doc) continue;
    if (evidence.length >= MAX_EVIDENCE || chars + row.text.length > EVIDENCE_CHAR_BUDGET) break;
    evidence.push({
      chunkId: String(row._id),
      documentId: doc.documentId,
      documentTitle: doc.title,
      versionNumber: doc.versionNumber,
      pageNumber: row.pageNumber,
      text: row.text,
    });
    chars += row.text.length;
  }

  if (evidence.length === 0) return { ...finalizeAnswer({ answer: "", citations: [], insufficientEvidence: true }, []), scopeEmpty: false };

  const convo = recent.length
    ? `Conversation so far (context only, not a source of facts):\n${recent.map((t) => `${t.role}: ${t.content.slice(0, 600)}`).join("\n")}\n\n`
    : "";
  const prompt = `${convo}Sources:\n${buildSourcesBlock(evidence)}\n\nQuestion: ${question}`;
  const raw = await generateJson<ModelAnswer>({ system: SYSTEM_INSTRUCTION, prompt, schema: ANSWER_SCHEMA });

  return {
    ...finalizeAnswer(
      {
        answer: typeof raw.answer === "string" ? raw.answer : "",
        citations: Array.isArray(raw.citations) ? raw.citations.filter((c) => typeof c === "string") : [],
        insufficientEvidence: raw.insufficientEvidence === true,
      },
      evidence,
    ),
    scopeEmpty: false,
  };
}
