import { Router } from "express";
import multer from "multer";
import { env } from "../../config/env";
import { requireAuth } from "../../middleware/auth";
import { HttpError } from "../../middleware/errors";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

// TODO slice 2: list the user's documents with active/pending version info.
documentsRouter.get("/", (_req, res) => {
  res.json([]);
});

// TODO slice 2: validate %PDF header, SHA-256 dedupe, create document + version,
// respond 202, then run ingestion (extract → chunk → embed → upsert → activate).
documentsRouter.post("/", upload.single("file"), () => {
  throw new HttpError(501, "Upload not implemented yet");
});

// TODO slice 4: explicit replacement — new version stays pending until indexed.
documentsRouter.post("/:id/versions", upload.single("file"), () => {
  throw new HttpError(501, "Versioning not implemented yet");
});

// TODO slice 4: mark DELETING, delete vectors by filter, chunks, affected messages.
documentsRouter.delete("/:id", () => {
  throw new HttpError(501, "Delete not implemented yet");
});
