import { createHash } from "node:crypto";
import { Types } from "mongoose";
import { HttpError } from "../../middleware/errors";
import { looksLikePdf } from "../../integrations/pdf";
import { DocumentModel, DocumentVersion } from "./document.model";
import { enqueueIngestion, newLease } from "./ingestion.service";

/** Matches frontend/src/lib/types.ts DocumentSummary. */
export interface DocumentSummary {
  id: string;
  title: string;
  status: "PROCESSING" | "READY" | "FAILED" | "DELETING";
  activeVersionNumber: number | null;
  pendingVersionNumber: number | null;
  pageCount: number | null;
  error: string | null;
  updatedAt: string;
}

type DocRow = {
  _id: Types.ObjectId;
  title: string;
  status: DocumentSummary["status"];
  activeVersionId?: Types.ObjectId | null;
  pendingVersionId?: Types.ObjectId | null;
  error?: string | null;
  updatedAt: Date;
};

async function toSummaries(docs: DocRow[]): Promise<DocumentSummary[]> {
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
}

export async function listDocuments(userId: string): Promise<DocumentSummary[]> {
  const docs = await DocumentModel.find({ userId, status: { $ne: "DELETING" } })
    .sort({ updatedAt: -1 })
    .lean<DocRow[]>();
  return toSummaries(docs);
}

/** Multer decodes filenames as latin1; browsers send UTF-8. */
function titleFrom(originalname: string): string {
  const name = Buffer.from(originalname, "latin1").toString("utf8");
  return name.replace(/\.pdf$/i, "").trim().slice(0, 200) || "Untitled document";
}

export interface UploadResult {
  summary: DocumentSummary;
  duplicate: boolean;
}

export async function createDocumentFromUpload(
  userId: string,
  file: Express.Multer.File | undefined,
): Promise<UploadResult> {
  if (!file) throw new HttpError(400, "Attach a PDF in the 'file' field");
  if (!looksLikePdf(file.buffer)) throw new HttpError(400, "Only PDF files are supported");

  const checksum = createHash("sha256").update(file.buffer).digest("hex");

  // Exact duplicate of a file this user already has: return that document instead.
  // Only versions a live document points at count (active = searchable, pending = in progress),
  // so a failed or superseded upload of the same bytes can be uploaded again.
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
    originalFilename: Buffer.from(file.originalname, "latin1").toString("utf8"),
    sizeBytes: file.size,
    leaseUntil: newLease(),
  });
  const doc = await DocumentModel.create({
    _id: documentId,
    userId,
    title: titleFrom(file.originalname),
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
}
