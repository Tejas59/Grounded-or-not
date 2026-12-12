import type { ErrorRequestHandler, RequestHandler } from "express";
import { MulterError } from "multer";
import { ZodError } from "zod";
import { AiUnavailableError } from "../integrations/gemini";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const clientErrorStatus = (err: unknown): number | null => {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === "number" && status >= 400 && status < 500 ? status : null;
};

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not found" });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof MulterError) {
    const tooBig = err.code === "LIMIT_FILE_SIZE";
    res.status(tooBig ? 413 : 400).json({ error: tooBig ? "File is too large" : "Upload one PDF in the 'file' field" });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: err.issues[0]?.message ?? "Invalid request" });
    return;
  }
  if (err instanceof AiUnavailableError) {
    res
      .status(err.rateLimited ? 429 : 503)
      .json({
        error: err.rateLimited
          ? "The AI service is busy right now. Please wait a minute and try again."
          : "The AI service is temporarily unavailable. Please try again.",
      });
    return;
  }
  const status = clientErrorStatus(err);
  if (status) {
    res.status(status).json({ error: status === 413 ? "Request is too large" : "Invalid request" });
    return;
  }
  console.error("Unhandled API error", { method: req.method });
  res.status(500).json({ error: "Internal server error" });
};
