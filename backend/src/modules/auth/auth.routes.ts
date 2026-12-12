import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { clearSessionCookie, readSession, setSessionCookie } from "../../middleware/auth";
import { currentUser, login, signup } from "./auth.service";

const credentials = z.object({
  email: z.email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: { error: "Too many attempts. Please wait a few minutes and try again." },
});

export const authRouter = Router();

authRouter.post("/signup", authLimiter, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const { user, token } = await signup(email, password);
  setSessionCookie(res, token);
  res.status(201).json({ user });
});

authRouter.post("/login", authLimiter, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const { user, token } = await login(email, password);
  setSessionCookie(res, token);
  res.json({ user });
});

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get("/me", async (req, res) => {
  const session = readSession(req);
  const user = await currentUser(session);
  if (!user && session) clearSessionCookie(res);
  res.json({ user });
});
