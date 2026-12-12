import { SystemMessage } from "@langchain/core/messages";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { Types } from "mongoose";
import { z } from "zod";
import { callModel, chatModel, fastChatModel } from "../../integrations/gemini";
import { DocumentModel, DocumentVersion } from "../documents/document.model";
import { buildSourcesBlock, finalizeAnswer, SYSTEM_INSTRUCTION } from "./grounding";
import { HybridRetriever } from "./hybrid-retriever";
import type { HistoryTurn, ScopedDocument } from "../../types/rag";
import type { EvidenceChunk, FinalAnswer } from "../../types/grounding";

const FUSED_CANDIDATES = 20;
const MAX_EVIDENCE = 8;
const EVIDENCE_CHAR_BUDGET = 12_000;
const HISTORY_TURNS = 6;

export const resolveScope = async (userId: string, documentIds: Types.ObjectId[]): Promise<ScopedDocument[]> => {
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
};

const REWRITE_SYSTEM = `Rewrite the user's latest message as one standalone search query for their documents, using the conversation for context (resolve "it", "that", "the second one", etc.).
Keep names, numbers, units, model numbers and codes exactly as written. Output only the query, nothing else.`;

const rewritePrompt = ChatPromptTemplate.fromMessages([
  new SystemMessage(REWRITE_SYSTEM),
  ["human", "{conversation}\nuser: {question}"],
]);

const answerPrompt = ChatPromptTemplate.fromMessages([
  new SystemMessage(SYSTEM_INSTRUCTION),
  ["human", "{conversation}Sources:\n{sources}\n\nQuestion: {question}"],
]);

const AnswerSchema = z.object({
  answer: z.string().describe("The answer with [S#] citation markers."),
  citations: z.array(z.string()).describe("Source ids used, e.g. S1."),
  insufficientEvidence: z.boolean(),
});

const formatHistory = (history: HistoryTurn[]) => history.map((t) => `${t.role}: ${t.content.slice(0, 600)}`).join("\n");

const standaloneQuery = async (question: string, history: HistoryTurn[]): Promise<string> => {
  if (history.length === 0) return question;
  const chain = rewritePrompt.pipe(fastChatModel()).pipe(new StringOutputParser());
  try {
    const q = (await callModel(() => chain.invoke({ conversation: formatHistory(history), question }))).trim();
    return q && q.length < 500 ? q : question;
  } catch {
    return question;
  }
};

export const answerQuestion = async (
  userId: string,
  documentIds: Types.ObjectId[],
  question: string,
  history: HistoryTurn[],
): Promise<FinalAnswer & { scopeEmpty: boolean }> => {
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
  const retriever = new HybridRetriever({
    scope: { userId, activeVersionIds: scope.map((d) => d.versionId) },
    k: FUSED_CANDIDATES,
  });
  const docs = await retriever.invoke(query);
  const docByVersion = new Map(scope.map((d) => [d.versionId, d]));

  const evidence: EvidenceChunk[] = [];
  let chars = 0;
  for (const { pageContent, metadata } of docs) {
    const doc = docByVersion.get(metadata.versionId);
    if (!doc) continue;
    if (evidence.length >= MAX_EVIDENCE || chars + pageContent.length > EVIDENCE_CHAR_BUDGET) break;
    evidence.push({
      chunkId: metadata.chunkId,
      documentId: doc.documentId,
      documentTitle: doc.title,
      versionNumber: doc.versionNumber,
      pageNumber: metadata.pageNumber,
      text: pageContent,
    });
    chars += pageContent.length;
  }

  if (evidence.length === 0) {
    return { ...finalizeAnswer({ answer: "", citations: [], insufficientEvidence: true }, []), scopeEmpty: false };
  }

  const chain = answerPrompt.pipe(chatModel().withStructuredOutput(AnswerSchema, { name: "grounded_answer" }));
  const raw = await callModel(() =>
    chain.invoke({
      conversation: recent.length
        ? `Conversation so far (context only, not a source of facts):\n${formatHistory(recent)}\n\n`
        : "",
      sources: buildSourcesBlock(evidence),
      question,
    }),
  );

  return { ...finalizeAnswer(raw, evidence), scopeEmpty: false };
};
