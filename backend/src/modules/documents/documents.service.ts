import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { isObjectId } from "../../db/object-id";
import { HttpError } from "../../middleware/errors";
import { looksLikePdf } from "../../integrations/pdf";
import { DocumentModel, DocumentVersion } from "./document.model";
import { enqueueIngestion, ingestionQueueFull, newLease } from "./ingestion.service";
import type { DocumentSummary, DocRow, UploadResult } from "../../types/documents";

const toSummaries = async (docs: DocRow[]): Promise<DocumentSummary[]> => {
  const versionIds = docs.flatMap((d) => [d.activeVersionId, d.pendingVersionId]).filter(Boolean);
  const versions = await DocumentVersion.find({ _id: { $in: versionIds } }, { versionNumber: 1, pageCount: 1 }).lean();
  const byId = new Map(versions.map((v) => [String(v._id), v]));
  return docs.map((d) => {
    const active = d.activeVersionId ? byId.get(String(d.activeVersionId)) : undefined;
    const pending = d.pendingVersionId ? byId.get(String(d.pendingVersionId)) : undefined;
    return {
      id: String(d._id),
      title: d.title,
      status: d.status,
      activeVersionNumber: active?.versionNumber ?? null,
      pendingVersionNumber: pending?.versionNumber ?? null,
      pageCount: active?.pageCount ?? null,
      error: d.error ?? null,
      updatedAt: d.updatedAt.toISOString(),
    };
  });
};

export const listDocuments = async (userId: string): Promise<DocumentSummary[]> => {
  const docs = await DocumentModel.find({ userId, status: { $ne: "DELETING" } })
    .sort({ updatedAt: -1 })
    .lean<DocRow[]>();
  return toSummaries(docs);
};

const titleFrom = (filename: string): string => filename.replace(/\.pdf$/i, "").trim().slice(0, 200) || "Untitled document";

const readUpload = (file: Express.Multer.File | undefined) => {
  if (!file) throw new HttpError(400, "Attach a PDF in the 'file' field");
  if (!looksLikePdf(file.buffer)) throw new HttpError(400, "Only PDF files are supported");
  if (ingestionQueueFull()) throw new HttpError(503, "The server is busy processing other uploads. Please try again in a minute.");
  return {
    file,
    checksum: createHash("sha256").update(file.buffer).digest("hex"),
    originalFilename: Buffer.from(file.originalname, "latin1").toString("utf8"),
  };
};

const isDuplicateKey = (err: unknown) => (err as { code?: number }).code === 11000;

export const createDocumentFromUpload = async (
  userId: string,
  upload: Express.Multer.File | undefined,
): Promise<UploadResult> => {
  const { file, checksum, originalFilename } = readUpload(upload);

  const sameBytes = await DocumentVersion.find({ userId, checksum }, { _id: 1 }).lean();
  if (sameBytes.length) {
    const ids = sameBytes.map((v) => v._id);
    const doc = await DocumentModel.findOne({
      userId,
      status: { $ne: "DELETING" },
      $or: [{ activeVersionId: { $in: ids } }, { pendingVersionId: { $in: ids } }],
    }).lean<DocRow>();
    if (doc) return { summary: (await toSummaries([doc]))[0]!, duplicate: true };
  }

  const documentId = new Types.ObjectId();
  const version = await DocumentVersion.create({
    userId,
    documentId,
    versionNumber: 1,
    checksum,
    originalFilename,
    sizeBytes: file.size,
    leaseUntil: newLease(),
  });
  const doc = await DocumentModel.create({
    _id: documentId,
    userId,
    title: titleFrom(originalFilename),
    status: "PROCESSING",
    pendingVersionId: version._id,
  });

  enqueueIngestion({
    userId,
    documentId: String(documentId),
    versionId: String(version._id),
    bytes: file.buffer,
  });

  return { summary: (await toSummaries([doc.toObject() as DocRow]))[0]!, duplicate: false };
};

export const createVersionFromUpload = async (
  userId: string,
  documentId: string,
  upload: Express.Multer.File | undefined,
): Promise<UploadResult> => {
  if (!isObjectId(documentId)) throw new HttpError(404, "Document not found");
  const { file, checksum, originalFilename } = readUpload(upload);

  const doc = await DocumentModel.findOne({ _id: documentId, userId, status: { $ne: "DELETING" } }).lean<DocRow>();
  if (!doc) throw new HttpError(404, "Document not found");
  if (doc.pendingVersionId) throw new HttpError(409, "A new version is already processing. Wait for it to finish.");

  if (doc.activeVersionId) {
    const active = await DocumentVersion.findById(doc.activeVersionId, { checksum: 1 }).lean();
    if (active?.checksum === checksum) return { summary: (await toSummaries([doc]))[0]!, duplicate: true };
  }

  const latest = await DocumentVersion.findOne({ documentId }, { versionNumber: 1 }).sort({ versionNumber: -1 }).lean();
  let version;
  try {
    version = await DocumentVersion.create({
      userId,
      documentId,
      versionNumber: (latest?.versionNumber ?? 0) + 1,
      checksum,
      originalFilename,
      sizeBytes: file.size,
      leaseUntil: newLease(),
    });
  } catch (err) {
    if (isDuplicateKey(err)) throw new HttpError(409, "Another version was uploaded at the same time. Try again.");
    throw err;
  }

  const updated = await DocumentModel.findOneAndUpdate(
    { _id: documentId, userId, pendingVersionId: null, status: { $ne: "DELETING" } },
    {
      pendingVersionId: version._id,
      error: null,
      ...(doc.activeVersionId ? {} : { status: "PROCESSING" }),
    },
    { new: true },
  ).lean<DocRow>();
  if (!updated) {
    await version.deleteOne();
    const stillLive = await DocumentModel.exists({ _id: documentId, userId, status: { $ne: "DELETING" } });
    throw stillLive
      ? new HttpError(409, "A new version is already processing. Wait for it to finish.")
      : new HttpError(404, "Document not found");
  }

  enqueueIngestion({ userId, documentId, versionId: String(version._id), bytes: file.buffer });
  return { summary: (await toSummaries([updated]))[0]!, duplicate: false };
};
