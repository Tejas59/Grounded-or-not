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

documentsRouter.get("/", async (req, res) => {
  res.json(await listDocuments(userId(req)));
});

documentsRouter.post("/", upload.single("file"), async (req, res) => {
  const { summary, duplicate } = await createDocumentFromUpload(userId(req), req.file);
  res.status(duplicate ? 200 : 202).json(summary);
});

documentsRouter.post("/:id/versions", upload.single("file"), () => {
  throw new HttpError(501, "Versioning not implemented yet");
});

documentsRouter.delete("/:id", () => {
  throw new HttpError(501, "Delete not implemented yet");
});
