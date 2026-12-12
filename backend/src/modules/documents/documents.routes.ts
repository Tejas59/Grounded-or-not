import { Router } from "express";
import multer from "multer";
import { env } from "../../config/env";
import { requireAuth, userId } from "../../middleware/auth";
import { HttpError } from "../../middleware/errors";
import { createDocumentFromUpload, listDocuments } from "./documents.service";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

export const documentsRouter = Router();
documentsRouter.use(requireAuth);

/** The user's library, newest first. Poll this while a document is PROCESSING. */
documentsRouter.get("/", async (req, res) => {
  res.json(await listDocuments(userId(req)));
});

/**
 * Upload a PDF. 202 = accepted and processing in the background (extract → chunk →
 * embed → dense + sparse upsert → activate). 200 = exact duplicate, existing document returned.
 */
documentsRouter.post("/", upload.single("file"), async (req, res) => {
  const { summary, duplicate } = await createDocumentFromUpload(userId(req), req.file);
  res.status(duplicate ? 200 : 202).json(summary);
});

// TODO slice 4: explicit replacement — new version stays pending until indexed.
documentsRouter.post("/:id/versions", upload.single("file"), () => {
  throw new HttpError(501, "Versioning not implemented yet");
});

// TODO slice 4: mark DELETING, delete vectors by filter, chunks, affected messages.
documentsRouter.delete("/:id", () => {
  throw new HttpError(501, "Delete not implemented yet");
});
