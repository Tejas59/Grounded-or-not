import { Router } from "express";
import { requireAuth } from "../../middleware/auth";
import { HttpError } from "../../middleware/errors";

export const chatRouter = Router();
chatRouter.use(requireAuth);

// TODO slice 3: chat sessions + messages.
// POST /sessions/:id/messages → rag.service: resolve active versions → retrieve →
// hydrate from Mongo → Gemini JSON answer → validate citations → persist.
chatRouter.post("/sessions", () => {
  throw new HttpError(501, "Chat not implemented yet");
});
chatRouter.get("/sessions/:id/messages", () => {
  throw new HttpError(501, "Chat not implemented yet");
});
chatRouter.post("/sessions/:id/messages", () => {
  throw new HttpError(501, "Chat not implemented yet");
});
