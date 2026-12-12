import { isObjectId } from "../../db/object-id";
import { HttpError } from "../../middleware/errors";
import type { MessageDto, MessageRow, SessionDto, SessionRow } from "../../types/chat";
import { allDocumentsLive, REDACTED_ANSWER } from "../documents/deletion.service";
import { DocumentModel } from "../documents/document.model";
import { answerQuestion } from "../rag/rag.service";
import { ChatSession, Message } from "./chat.model";

const HISTORY_TURNS = 6;

const toSessionDto = (s: SessionRow): SessionDto => ({
  id: String(s._id),
  title: s.title,
  documentIds: s.documentIds.map(String),
  createdAt: s.createdAt.toISOString(),
  updatedAt: s.updatedAt.toISOString(),
});

const toMessageDto = (m: MessageRow): MessageDto => {
  return {
    id: String(m._id),
    role: m.role as MessageDto["role"],
    content: m.content,
    citations: (m.citations ?? []).map((c) => ({ ...c, documentId: String(c.documentId) })),
    insufficientEvidence: m.insufficientEvidence ?? false,
    redacted: m.redacted ?? false,
    createdAt: m.createdAt.toISOString(),
  };
};

const ownedSession = async (userId: string, sessionId: string) => {
  if (!isObjectId(sessionId)) throw new HttpError(404, "Chat not found");
  const session = await ChatSession.findOne({ _id: sessionId, userId });
  if (!session) throw new HttpError(404, "Chat not found");
  return session;
};

export const listSessions = async (userId: string): Promise<SessionDto[]> => {
  const rows = await ChatSession.find({ userId }).sort({ updatedAt: -1 }).limit(100).lean<SessionRow[]>();
  return rows.map(toSessionDto);
};

export const createSession = async (userId: string, documentIds: string[]): Promise<SessionDto> => {
  const unique = [...new Set(documentIds)];
  if (unique.some((id) => !isObjectId(id))) throw new HttpError(400, "Invalid document id");
  if (unique.length) {
    const owned = await DocumentModel.countDocuments({ _id: { $in: unique }, userId, status: { $ne: "DELETING" } });
    if (owned !== unique.length) throw new HttpError(404, "Document not found");
  }
  const session = await ChatSession.create({ userId, documentIds: unique });
  return toSessionDto(session.toObject() as unknown as SessionRow);
};

export const deleteSession = async (userId: string, sessionId: string): Promise<void> => {
  const session = await ownedSession(userId, sessionId);
  await Message.deleteMany({ sessionId: session._id, userId });
  await session.deleteOne();
};

export const listMessages = async (userId: string, sessionId: string): Promise<MessageDto[]> => {
  const session = await ownedSession(userId, sessionId);
  const rows = await Message.find({ sessionId: session._id, userId }).sort({ createdAt: 1, _id: 1 }).lean();
  return rows.map(toMessageDto);
};

export const sendMessage = async (
  userId: string,
  sessionId: string,
  content: string,
): Promise<{ userMessage: MessageDto; assistantMessage: MessageDto }> => {
  const session = await ownedSession(userId, sessionId);
  const recent = await Message.find({ sessionId: session._id, userId }, { role: 1, content: 1 })
    .sort({ createdAt: -1, _id: -1 })
    .limit(HISTORY_TURNS)
    .lean();
  const history = recent.reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const result = await answerQuestion(userId, [...session.documentIds], content, history);
  const citedLive = await allDocumentsLive(result.citations.map((c) => c.documentId));

  const userMessage = await Message.create({ sessionId: session._id, userId, role: "user", content });
  const assistantMessage = await Message.create({
    sessionId: session._id,
    userId,
    role: "assistant",
    ...(citedLive
      ? { content: result.answer, citations: result.citations, insufficientEvidence: result.insufficientEvidence }
      : { content: REDACTED_ANSWER, citations: [], redacted: true }),
  });

  if (session.title === "New chat") session.title = content.replace(/\s+/g, " ").trim().slice(0, 60);
  session.updatedAt = new Date();
  await session.save();

  return {
    userMessage: toMessageDto(userMessage.toObject()),
    assistantMessage: toMessageDto(assistantMessage.toObject()),
  };
};
