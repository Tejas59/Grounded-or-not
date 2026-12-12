import { Types } from "mongoose";
import { env } from "../../config/env";
import { geminiEmbedder } from "../../integrations/gemini";
import { extractPages, PdfError } from "../../integrations/pdf";
import { deleteChunks, upsertChunks } from "../../integrations/pinecone";
import { chunkPages } from "../rag/chunker";
import { Chunk, DocumentModel, DocumentVersion } from "./document.model";

/**
 * In-process ingestion: extract → chunk → save chunks (Mongo) → embed → upsert (dense + sparse)
 * → activate. There is no job queue (cut for scope), so a crash or restart loses the PDF bytes.
 *
 * Lease: while a version is queued or being processed, its instance renews `leaseUntil`.
 * A sweep (at startup and every few minutes) fails versions whose lease expired: their
 * instance died. A version being worked on by another live instance (e.g. the old instance
 * during a Render deploy) keeps a fresh lease and is left alone.
 */

export const CHUNKER_VERSION = 1;
const MAX_CONCURRENT = 2; // PDF parsing and embedding batches are memory-heavy on a small instance
const LEASE_MS = 3 * 60_000;
const RENEW_EVERY_MS = 60_000;
const SWEEP_EVERY_MS = 2 * 60_000;
const GENERIC_FAILURE = "Processing failed. Please try uploading again.";
const INTERRUPTED = "Processing was interrupted (server restart or crash). Please upload the file again.";

export const newLease = () => new Date(Date.now() + LEASE_MS);

export interface IngestJob {
  userId: string;
  documentId: string;
  versionId: string;
  bytes: Buffer;
}

// --- tiny concurrency limiter -------------------------------------------------
let running = 0;
const waiting: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** Fire-and-forget entry point used by the upload route. Never throws. */
export function enqueueIngestion(job: IngestJob): void {
  // Renew from enqueue time: a job waiting for a slot is still alive.
  const renew = setInterval(() => {
    DocumentVersion.updateOne({ _id: job.versionId, status: "PROCESSING" }, { leaseUntil: newLease() }).catch(
      (err) => console.error(`Lease renewal failed for version ${job.versionId}:`, err?.message),
    );
  }, RENEW_EVERY_MS);

  void withSlot(() => ingestVersion(job))
    .catch((err) => console.error(`Ingestion crashed for version ${job.versionId}:`, err))
    .finally(() => clearInterval(renew));
}

class NoTextError extends Error {}

export async function ingestVersion({ userId, documentId, versionId, bytes }: IngestJob): Promise<void> {
  const started = Date.now();
  try {
    const { pageCount, pages } = await extractPages(bytes, env.MAX_PDF_PAGES);
    const pieces = chunkPages(pages);
    if (pieces.length === 0) throw new NoTextError();

    // Chunks go to Mongo first, so their ids are known for cleanup if a later step fails.
    const chunks = pieces.map((p) => ({
      _id: `${versionId}:${p.pageNumber}:${p.ordinal}`,
      userId: new Types.ObjectId(userId),
      documentId: new Types.ObjectId(documentId),
      versionId: new Types.ObjectId(versionId),
      pageNumber: p.pageNumber,
      ordinal: p.ordinal,
      text: p.text,
    }));
    await Chunk.deleteMany({ versionId }); // idempotent if this version is ever retried
    await Chunk.insertMany(chunks, { ordered: false });

    const vectors = await geminiEmbedder.embedDocuments(chunks.map((c) => c.text));
    await upsertChunks(
      userId,
      chunks.map((c) => ({ id: c._id, text: c.text, documentId, versionId, pageNumber: c.pageNumber })),
      vectors,
    );

    // Conditional: if a sweep already failed this version, don't resurrect it.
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
    // Only activate if the document still expects this version and wasn't deleted meanwhile.
    const activated =
      finished &&
      (await DocumentModel.findOneAndUpdate(
        { _id: documentId, userId, pendingVersionId: versionId, status: { $ne: "DELETING" } },
        { status: "READY", activeVersionId: versionId, pendingVersionId: null, error: null },
      ));
    if (!activated) {
      await purgeVersionArtifacts(userId, versionId);
      return;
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
      console.error(`Ingestion failed for version ${versionId}:`, err instanceof Error ? err.message : err);
    }
    await failVersion(userId, documentId, versionId, message, {});
  }
}

/** Removes a version's vectors (both indexes) and chunk rows. Ids come from Mongo. */
export async function purgeVersionArtifacts(userId: string, versionId: string): Promise<void> {
  const ids = (await Chunk.find({ versionId }, { _id: 1 }).lean()).map((c) => String(c._id));
  if (ids.length) await deleteChunks(userId, ids);
  await Chunk.deleteMany({ versionId });
}

/**
 * Marks a version FAILED (only if it is still PROCESSING and matches `extra`), then cleans its
 * partial data. A document with an active version keeps serving it: a failed replacement
 * never breaks a working document. Returns false if someone else already settled the version.
 */
async function failVersion(
  userId: string,
  documentId: string,
  versionId: string,
  message: string,
  extra: Record<string, unknown>,
): Promise<boolean> {
  const claimed = await DocumentVersion.findOneAndUpdate(
    { _id: versionId, status: "PROCESSING", ...extra },
    { status: "FAILED", error: message, leaseUntil: null },
  );
  if (!claimed) return false;

  try {
    await purgeVersionArtifacts(userId, versionId);
  } catch (err) {
    console.error(`Cleanup failed for version ${versionId}:`, err instanceof Error ? err.message : err);
  }
  const doc = await DocumentModel.findOne({ _id: documentId, pendingVersionId: versionId });
  if (doc && doc.status !== "DELETING") {
    doc.pendingVersionId = null;
    doc.error = message;
    doc.status = doc.activeVersionId ? "READY" : "FAILED";
    await doc.save();
  }
  return true;
}

/** Fails versions whose instance stopped renewing the lease. */
export async function sweepExpiredIngestions(): Promise<void> {
  const expired = { $or: [{ leaseUntil: { $lt: new Date() } }, { leaseUntil: null }] };
  const stuck = await DocumentVersion.find({ status: "PROCESSING", ...expired }).lean();
  let failed = 0;
  for (const v of stuck) {
    const ok = await failVersion(String(v.userId), String(v.documentId), String(v._id), INTERRUPTED, expired);
    if (ok) failed++;
  }
  if (failed) console.warn(`Marked ${failed} interrupted ingestion(s) as failed`);
}

export function startIngestionSweeper(): void {
  const run = () => sweepExpiredIngestions().catch((err) => console.error("Ingestion sweep failed:", err?.message));
  void run();
  setInterval(run, SWEEP_EVERY_MS).unref();
}
