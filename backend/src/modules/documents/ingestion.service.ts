import { Types } from "mongoose";
import { env } from "../../config/env";
import { embedDocuments } from "../../integrations/gemini";
import { loadPdf, PdfError } from "../../integrations/pdf";
import { deleteChunks, upsertChunks } from "../../integrations/pinecone";
import { chunkPages } from "../rag/chunker";
import { Chunk, DocumentModel, DocumentVersion } from "./document.model";
import type { IndexedVersion, IngestJob } from "../../types/ingestion";

const CHUNKER_VERSION = 4;
const MAX_CONCURRENT = 2;
const MAX_QUEUED = 20;
const LEASE_MS = 3 * 60_000;
const RENEW_EVERY_MS = 60_000;
const SWEEP_EVERY_MS = 2 * 60_000;
const GENERIC_FAILURE = "Processing failed. Please try uploading again.";
const INTERRUPTED = "Processing was interrupted (server restart or crash). Please upload the file again.";

export const newLease = () => new Date(Date.now() + LEASE_MS);

let running = 0;
const waiting: (() => void)[] = [];

const acquireSlot = async (): Promise<void> => {
  if (running < MAX_CONCURRENT) {
    running++;
    return;
  }
  await new Promise<void>((resolve) => waiting.push(resolve));
};

const releaseSlot = (): void => {
  const next = waiting.shift();
  if (next) next();
  else running--;
};

export const ingestionQueueFull = (): boolean => waiting.length >= MAX_QUEUED;

export const enqueueIngestion = (job: IngestJob): void => {
  const renew = setInterval(() => {
    DocumentVersion.updateOne({ _id: job.versionId, status: "PROCESSING" }, { leaseUntil: newLease() }).catch(
      () => console.error(`Lease renewal failed for version ${job.versionId}`),
    );
  }, RENEW_EVERY_MS);

  void (async () => {
    await acquireSlot();
    try {
      await ingestVersion(job);
    } catch {
      console.error(`Ingestion crashed for version ${job.versionId}`);
    } finally {
      releaseSlot();
      clearInterval(renew);
    }
  })();
};

class NoTextError extends PdfError {
  constructor() {
    super("No extractable text found. Scanned (image-only) PDFs aren't supported yet.");
  }
}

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

const purgeQuietly = (userId: string, versionId: string, knownIds: string[] = []): Promise<void> =>
  purgeVersionArtifacts(userId, versionId, knownIds).catch(() =>
    console.error(`Cleanup failed for version ${versionId}`),
  );

const indexVersion = async (
  { userId, documentId, versionId, bytes }: IngestJob,
  chunkIds: string[],
): Promise<IndexedVersion> => {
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
  chunkIds.push(...chunks.map((c) => c._id));

  await Chunk.deleteMany({ versionId });
  await Chunk.insertMany(chunks, { ordered: false });
  const vectors = await embedDocuments(chunks.map((c) => c.text));
  await upsertChunks(
    userId,
    chunks.map((c) => ({ id: c._id, text: c.text, documentId, versionId, pageNumber: c.pageNumber })),
    vectors,
  );
  return { pageCount, chunkCount: chunks.length };
};

const retireVersion = async (userId: string, versionId: string): Promise<void> => {
  try {
    await DocumentVersion.updateOne({ _id: versionId }, { status: "SUPERSEDED" });
    await purgeVersionArtifacts(userId, versionId);
  } catch {
    console.error(`Cleanup failed for superseded version ${versionId}`);
  }
};

const activateVersion = async (
  { userId, documentId, versionId }: IngestJob,
  { pageCount, chunkCount }: IndexedVersion,
  chunkIds: string[],
): Promise<boolean> => {
  const finished = await DocumentVersion.findOneAndUpdate(
    { _id: versionId, status: "PROCESSING" },
    {
      status: "READY",
      pageCount,
      chunkCount,
      embeddingModel: env.GEMINI_EMBEDDING_MODEL,
      chunkerVersion: CHUNKER_VERSION,
      error: null,
      leaseUntil: null,
    },
  );
  const previous =
    finished &&
    (await DocumentModel.findOneAndUpdate(
      { _id: documentId, userId, pendingVersionId: versionId, status: { $ne: "DELETING" } },
      { status: "READY", activeVersionId: versionId, pendingVersionId: null, error: null },
    ));
  if (!previous) {
    await purgeQuietly(userId, versionId, chunkIds);
    return false;
  }
  if (previous.activeVersionId) await retireVersion(userId, String(previous.activeVersionId));
  return true;
};

const failVersion = async (
  userId: string,
  documentId: string,
  versionId: string,
  message: string,
  onlyIf: Record<string, unknown> = {},
): Promise<boolean> => {
  const claimed = await DocumentVersion.findOneAndUpdate(
    { _id: versionId, status: "PROCESSING", ...onlyIf },
    { status: "FAILED", error: message, leaseUntil: null },
  );
  if (!claimed) return false;

  await purgeQuietly(userId, versionId);
  await DocumentModel.updateOne(
    { _id: documentId, pendingVersionId: versionId, status: { $ne: "DELETING" }, activeVersionId: null },
    { status: "FAILED", pendingVersionId: null, error: message },
  );
  await DocumentModel.updateOne(
    { _id: documentId, pendingVersionId: versionId, status: { $ne: "DELETING" }, activeVersionId: { $ne: null } },
    { status: "READY", pendingVersionId: null, error: `The new version was not applied. ${message}` },
  );
  return true;
};

const ingestVersion = async (job: IngestJob): Promise<void> => {
  const { userId, documentId, versionId } = job;
  const started = Date.now();
  const chunkIds: string[] = [];

  let indexed: IndexedVersion;
  try {
    indexed = await indexVersion(job, chunkIds);
  } catch (err) {
    if (!(err instanceof PdfError)) console.error(`Ingestion failed for version ${versionId}`);
    const message = err instanceof PdfError ? err.message : GENERIC_FAILURE;
    const claimed = await failVersion(userId, documentId, versionId, message);
    if (!claimed) await purgeQuietly(userId, versionId, chunkIds);
    return;
  }

  if (await activateVersion(job, indexed, chunkIds)) {
    console.log(`Indexed version ${versionId}: ${indexed.pageCount} pages, ${indexed.chunkCount} chunks in ${Date.now() - started}ms`);
  }
};

const sweepExpiredIngestions = async (): Promise<void> => {
  const expired = { $or: [{ leaseUntil: { $lt: new Date() } }, { leaseUntil: null }] };
  const stuck = await DocumentVersion.find({ status: "PROCESSING", ...expired }).lean();
  let failed = 0;
  for (const v of stuck) {
    if (await failVersion(String(v.userId), String(v.documentId), String(v._id), INTERRUPTED, expired)) failed++;
  }
  if (failed) console.warn(`Marked ${failed} interrupted ingestion(s) as failed`);
};

export const startIngestionSweeper = (): void => {
  const run = () => sweepExpiredIngestions().catch(() => console.error("Ingestion sweep failed"));
  void run();
  setInterval(run, SWEEP_EVERY_MS).unref();
};
