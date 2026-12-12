import { Types } from "mongoose";
import { env } from "../../config/env";
import { embedDocuments } from "../../integrations/gemini";
import { loadPdf, PdfError } from "../../integrations/pdf";
import { deleteChunks, upsertChunks } from "../../integrations/pinecone";
import { chunkPages } from "../rag/chunker";
import { Chunk, DocumentModel, DocumentVersion } from "./document.model";
import type { IngestJob } from "../../types/ingestion";


export const CHUNKER_VERSION = 3;
const MAX_CONCURRENT = 2;
const LEASE_MS = 3 * 60_000;
const RENEW_EVERY_MS = 60_000;
const SWEEP_EVERY_MS = 2 * 60_000;
const GENERIC_FAILURE = "Processing failed. Please try uploading again.";
const INTERRUPTED = "Processing was interrupted (server restart or crash). Please upload the file again.";

export const newLease = () => new Date(Date.now() + LEASE_MS);

let running = 0;
const waiting: (() => void)[] = [];
const withSlot = async <T>(fn: () => Promise<T>): Promise<T> => {
  if (running >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
};

export const enqueueIngestion = (job: IngestJob): void => {
  const renew = setInterval(() => {
    DocumentVersion.updateOne({ _id: job.versionId, status: "PROCESSING" }, { leaseUntil: newLease() }).catch(
      () => console.error(`Lease renewal failed for version ${job.versionId}`),
    );
  }, RENEW_EVERY_MS);

  void withSlot(() => ingestVersion(job))
    .catch(() => console.error(`Ingestion crashed for version ${job.versionId}`))
    .finally(() => clearInterval(renew));
};

class NoTextError extends Error {}

export const ingestVersion = async ({ userId, documentId, versionId, bytes }: IngestJob): Promise<void> => {
  const started = Date.now();
  let chunkIds: string[] = [];
  try {
    const { pageCount, pages } = await loadPdf(bytes, env.MAX_PDF_PAGES);
    const pieces = await chunkPages(pages);
    if (pieces.length === 0) throw new NoTextError();

    const chunks = pieces.map((p) => ({
      _id: `${versionId}:${p.pageNumber}:${p.ordinal}`,
      userId: new Types.ObjectId(userId),
      documentId: new Types.ObjectId(documentId),
      versionId: new Types.ObjectId(versionId),
      pageNumber: p.pageNumber,
      ordinal: p.ordinal,
      text: p.text,
    }));
    chunkIds = chunks.map((c) => c._id);
    await Chunk.deleteMany({ versionId });
    await Chunk.insertMany(chunks, { ordered: false });

    const vectors = await embedDocuments(chunks.map((c) => c.text));
    await upsertChunks(
      userId,
      chunks.map((c) => ({ id: c._id, text: c.text, documentId, versionId, pageNumber: c.pageNumber })),
      vectors,
    );

    const finished = await DocumentVersion.findOneAndUpdate(
      { _id: versionId, status: "PROCESSING" },
      {
        status: "READY",
        pageCount,
        chunkCount: chunks.length,
        embeddingModel: env.GEMINI_EMBEDDING_MODEL,
        chunkerVersion: CHUNKER_VERSION,
        error: null,
        leaseUntil: null,
      },
    );
    const activated =
      finished &&
      (await DocumentModel.findOneAndUpdate(
        { _id: documentId, userId, pendingVersionId: versionId, status: { $ne: "DELETING" } },
        { status: "READY", activeVersionId: versionId, pendingVersionId: null, error: null },
      ));
    if (!activated) {
      await purgeVersionArtifacts(userId, versionId, chunkIds);
      return;
    }
    if (activated.activeVersionId && String(activated.activeVersionId) !== versionId) {
      await retireVersion(userId, String(activated.activeVersionId));
    }
    console.log(`Indexed version ${versionId}: ${pageCount} pages, ${chunks.length} chunks in ${Date.now() - started}ms`);
  } catch (err) {
    const message =
      err instanceof PdfError
        ? err.message
        : err instanceof NoTextError
          ? "No extractable text found. Scanned (image-only) PDFs aren't supported yet."
          : GENERIC_FAILURE;
    if (!(err instanceof PdfError || err instanceof NoTextError)) {
      console.error(`Ingestion failed for version ${versionId}`);
    }
    const claimed = await failVersion(userId, documentId, versionId, message, {});
    if (!claimed && chunkIds.length) {
      await purgeVersionArtifacts(userId, versionId, chunkIds).catch(() =>
        console.error(`Cleanup failed for abandoned version ${versionId}`),
      );
    }
  }
};

export const purgeVersionArtifacts = async (
  userId: string,
  versionId: string,
  knownIds: string[] = [],
): Promise<void> => {
  const stored = (await Chunk.find({ versionId }, { _id: 1 }).lean()).map((c) => String(c._id));
  const ids = [...new Set([...stored, ...knownIds])];
  if (ids.length) await deleteChunks(userId, ids);
  await Chunk.deleteMany({ versionId });
};

const retireVersion = async (userId: string, versionId: string): Promise<void> => {
  await DocumentVersion.updateOne({ _id: versionId }, { status: "SUPERSEDED" });
  try {
    await purgeVersionArtifacts(userId, versionId);
  } catch {
    console.error(`Cleanup failed for superseded version ${versionId}`);
  }
};

const failVersion = async (
  userId: string,
  documentId: string,
  versionId: string,
  message: string,
  extra: Record<string, unknown>,
): Promise<boolean> => {
  const claimed = await DocumentVersion.findOneAndUpdate(
    { _id: versionId, status: "PROCESSING", ...extra },
    { status: "FAILED", error: message, leaseUntil: null },
  );
  if (!claimed) return false;

  try {
    await purgeVersionArtifacts(userId, versionId);
  } catch {
    console.error(`Cleanup failed for version ${versionId}`);
  }
  const doc = await DocumentModel.findOne({ _id: documentId, pendingVersionId: versionId });
  if (doc && doc.status !== "DELETING") {
    doc.pendingVersionId = null;
    doc.error = doc.activeVersionId ? `The new version was not applied. ${message}` : message;
    doc.status = doc.activeVersionId ? "READY" : "FAILED";
    await doc.save();
  }
  return true;
};

export const sweepExpiredIngestions = async (): Promise<void> => {
  const expired = { $or: [{ leaseUntil: { $lt: new Date() } }, { leaseUntil: null }] };
  const stuck = await DocumentVersion.find({ status: "PROCESSING", ...expired }).lean();
  let failed = 0;
  for (const v of stuck) {
    const ok = await failVersion(String(v.userId), String(v.documentId), String(v._id), INTERRUPTED, expired);
    if (ok) failed++;
  }
  if (failed) console.warn(`Marked ${failed} interrupted ingestion(s) as failed`);
};

export const startIngestionSweeper = (): void => {
  const run = () => sweepExpiredIngestions().catch(() => console.error("Ingestion sweep failed"));
  void run();
  setInterval(run, SWEEP_EVERY_MS).unref();
};
