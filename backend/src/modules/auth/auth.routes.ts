import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env";
import { HttpError } from "../../middleware/errors";
import { User } from "./user.model";

const credentials = z.object({
  email: z.email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

function issueToken(id: string, email: string) {
  return jwt.sign({ sub: id, email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 });

export const authRouter = Router();
authRouter.use(authLimiter);

authRouter.post("/signup", async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  if (await User.exists({ email })) throw new HttpError(409, "Email already registered");

  const user = await User.create({ email, passwordHash: await bcrypt.hash(password, 12) });
  const id = user._id.toString();
  res.status(201).json({ token: issueToken(id, email), user: { id, email } });
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await User.findOne({ email });
  // Same message for unknown email and wrong password.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, "Invalid email or password");
  }
  const id = user._id.toString();
  res.json({ token: issueToken(id, email), user: { id, email } });
});
