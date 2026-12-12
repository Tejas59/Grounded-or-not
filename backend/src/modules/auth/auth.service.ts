import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env";
import { HttpError } from "../../middleware/errors";
import type { AuthenticatedUser } from "../../types/auth";
import { User } from "./user.model";

const BCRYPT_ROUNDS = 12;

const issueToken = (user: AuthenticatedUser): string =>
  jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });

const isDuplicateKey = (err: unknown) => (err as { code?: number } | null)?.code === 11000;

export const signup = async (email: string, password: string) => {
  try {
    const created = await User.create({ email, passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) });
    const user = { id: String(created._id), email };
    return { user, token: issueToken(user) };
  } catch (err) {
    if (isDuplicateKey(err)) throw new HttpError(409, "Email already registered");
    throw err;
  }
};

export const login = async (email: string, password: string) => {
  const found = await User.findOne({ email });
  if (!found || !(await bcrypt.compare(password, found.passwordHash))) {
    throw new HttpError(401, "Invalid email or password");
  }
  const user = { id: String(found._id), email };
  return { user, token: issueToken(user) };
};

export const currentUser = async (session: AuthenticatedUser | null): Promise<AuthenticatedUser | null> => {
  if (!session) return null;
  const found = await User.findById(session.id, { email: 1 }).lean();
  return found ? { id: String(found._id), email: found.email } : null;
};
