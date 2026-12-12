import { Router } from "express";
import multer from "multer";
import { env } from "../../config/env";
import { requireAuth, userId } from "../../middleware/auth";
import { deleteDocument } from "./deletion.service";
import { createDocumentFromUpload, createVersionFromUpload, listDocuments } from "./documents.service";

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

documentsRouter.post("/:id/versions", upload.single("file"), async (req, res) => {
  const { summary, duplicate } = await createVersionFromUpload(userId(req), String(req.params.id), req.file);
  res.status(duplicate ? 200 : 202).json(summary);
});

documentsRouter.delete("/:id", async (req, res) => {
  const done = await deleteDocument(userId(req), String(req.params.id));
  if (done) {
    res.status(204).end();
    return;
  }
  res.status(202).json({ status: "DELETING" });
});
