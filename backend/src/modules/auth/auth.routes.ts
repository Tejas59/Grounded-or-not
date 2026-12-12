import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env";
import { HttpError } from "../../middleware/errors";
import { clearSessionCookie, readSession, setSessionCookie } from "../../middleware/auth";
import { User } from "./user.model";

const credentials = z.object({
  email: z.email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

const issueToken = (id: string, email: string) => {
  return jwt.sign({ sub: id, email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });
};

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 });

export const authRouter = Router();

authRouter.post("/signup", authLimiter, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  if (await User.exists({ email })) throw new HttpError(409, "Email already registered");

  const user = await User.create({ email, passwordHash: await bcrypt.hash(password, 12) });
  const id = user._id.toString();
  setSessionCookie(res, issueToken(id, email));
  res.status(201).json({ user: { id, email } });
});

authRouter.post("/login", authLimiter, async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, "Invalid email or password");
  }
  const id = user._id.toString();
  setSessionCookie(res, issueToken(id, email));
  res.json({ user: { id, email } });
});

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

authRouter.get("/me", async (req, res) => {
  const session = readSession(req);
  const user = session && (await User.findById(session.id, { email: 1 }).lean());
  if (!user) {
    if (session) clearSessionCookie(res);
    res.json({ user: null });
    return;
  }
  res.json({ user: { id: String(user._id), email: user.email } });
});
