import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { HttpError } from "./errors";
import type { AuthPayload } from "../types/auth";

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw new HttpError(401, "Not signed in");
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_SECRET) as AuthPayload;
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch {
    throw new HttpError(401, "Session expired, please sign in again");
  }
};

export const userId = (req: Express.Request): string => {
  if (!req.user) throw new HttpError(401, "Not signed in");
  return req.user.id;
};
