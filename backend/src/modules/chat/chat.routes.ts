import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { requireAuth, userId } from "../../middleware/auth";
import { createSession, deleteSession, listMessages, listSessions, sendMessage } from "./chat.service";

export const chatRouter = Router();
chatRouter.use(requireAuth);

// Each question costs embedding + up to two LLM calls: cap per signed-in user.
const askLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  keyGenerator: (req) => userId(req),
  message: { error: "Too many questions in a short time. Please wait a minute." },
});

const createBody = z.object({ documentIds: z.array(z.string()).max(200).default([]) });
const messageBody = z.object({
  content: z.string().trim().min(1, "Type a question").max(2000, "Questions are limited to 2,000 characters"),
});

chatRouter.get("/sessions", async (req, res) => {
  res.json(await listSessions(userId(req)));
});

/** documentIds empty = search all of the user's documents. */
chatRouter.post("/sessions", async (req, res) => {
  const { documentIds } = createBody.parse(req.body ?? {});
  res.status(201).json(await createSession(userId(req), documentIds));
});

chatRouter.delete("/sessions/:id", async (req, res) => {
  await deleteSession(userId(req), req.params.id);
  res.status(204).end();
});

chatRouter.get("/sessions/:id/messages", async (req, res) => {
  res.json(await listMessages(userId(req), req.params.id));
});

/** Returns both saved messages; nothing is saved if the answer could not be generated. */
chatRouter.post("/sessions/:id/messages", askLimiter, async (req, res) => {
  const { content } = messageBody.parse(req.body);
  res.status(201).json(await sendMessage(userId(req), req.params.id, content));
});
