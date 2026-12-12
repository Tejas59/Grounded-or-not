import type { CookieOptions, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { HttpError } from "./errors";
import type { AuthenticatedUser, AuthPayload } from "../types/auth";

export const SESSION_COOKIE = "docuchat_session";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

export const setSessionCookie = (res: Response, token: string) => {
  const { exp } = jwt.decode(token) as { exp: number };
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, expires: new Date(exp * 1000) });
};

export const clearSessionCookie = (res: Response) => {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
};

export const readSession = (req: Request): AuthenticatedUser | null => {
  const token: unknown = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== "string" || !token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
    return { id: payload.sub, email: payload.email };
  } catch {
    return null;
  }
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  const user = readSession(req);
  if (!user) throw new HttpError(401, "Not signed in");
  req.user = user;
  next();
};

export const userId = (req: Express.Request): string => {
  if (!req.user) throw new HttpError(401, "Not signed in");
  return req.user.id;
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const rejectCrossSiteWrites: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.get("sec-fetch-site") === "cross-site") throw new HttpError(403, "Cross-site request blocked");
  const origin = req.get("origin");
  if (origin && !env.corsOrigins.includes(origin)) throw new HttpError(403, "Cross-site request blocked");
  next();
};
