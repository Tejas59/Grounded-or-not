import { Types } from "mongoose";
import { AiUnavailableError } from "../../integrations/gemini";
import { HttpError } from "../../middleware/errors";
import type { MessageDto, MessageRow, SessionDto, SessionRow } from "../../types/chat";
import { DocumentModel } from "../documents/document.model";
import { answerQuestion } from "../rag/rag.service";
import { ChatSession, Message } from "./chat.model";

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

const isObjectId = (id: string) => Types.ObjectId.isValid(id) && String(new Types.ObjectId(id)) === id;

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
  const history = (await Message.find({ sessionId: session._id, userId }, { role: 1, content: 1 }).sort({ createdAt: -1, _id: -1 }).limit(6).lean())
    .reverse()
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  let result;
  try {
    const scopeIds = session.documentIds.map((id) => new Types.ObjectId(String(id)));
    result = await answerQuestion(userId, scopeIds, content, history);
  } catch (err) {
    if (err instanceof AiUnavailableError) {
      console.error("Answer generation failed", { rateLimited: err.rateLimited });
      throw err.rateLimited
        ? new HttpError(429, "The AI service is busy right now. Please wait a minute and try again.")
        : new HttpError(503, "The AI service is temporarily unavailable. Please try again.");
    }
    throw err;
  }

  const userMessage = await Message.create({ sessionId: session._id, userId, role: "user", content });
  const assistantMessage = await Message.create({
    sessionId: session._id,
    userId,
    role: "assistant",
    content: result.answer,
    citations: result.citations,
    insufficientEvidence: result.insufficientEvidence,
  });

  if (session.title === "New chat") session.title = content.replace(/\s+/g, " ").trim().slice(0, 60);
  session.updatedAt = new Date();
  await session.save();

  return {
    userMessage: toMessageDto(userMessage.toObject()),
    assistantMessage: toMessageDto(assistantMessage.toObject()),
  };
};
