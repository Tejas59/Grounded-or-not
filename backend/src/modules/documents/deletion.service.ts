import { Types } from "mongoose";
import { isObjectId } from "../../db/object-id";
import { HttpError } from "../../middleware/errors";
import { Message } from "../chat/chat.model";
import { DocumentModel, DocumentVersion } from "./document.model";
import { purgeVersionArtifacts } from "./ingestion.service";

const RETRY_AFTER_MS = 2 * 60_000;
const SWEEP_EVERY_MS = 2 * 60_000;
export const REDACTED_ANSWER = "This answer used a document that has since been deleted, so it was removed.";

const purgeDocument = async (userId: string, documentId: string): Promise<void> => {
  const versions = await DocumentVersion.find({ documentId, userId }, { _id: 1 }).lean();
  for (const v of versions) await purgeVersionArtifacts(userId, String(v._id));

  await Message.updateMany(
    { userId, role: "assistant", "citations.documentId": new Types.ObjectId(documentId) },
    { $set: { content: REDACTED_ANSWER, citations: [], insufficientEvidence: false, redacted: true } },
  );
  await DocumentVersion.deleteMany({ documentId, userId });
  await DocumentModel.deleteOne({ _id: documentId, userId, status: "DELETING" });
};

export const allDocumentsLive = async (documentIds: string[]): Promise<boolean> => {
  const unique = [...new Set(documentIds)];
  const live = await DocumentModel.countDocuments({ _id: { $in: unique }, status: { $ne: "DELETING" } });
  return live === unique.length;
};

export const deleteDocument = async (userId: string, documentId: string): Promise<boolean> => {
  if (!isObjectId(documentId)) throw new HttpError(404, "Document not found");
  const doc = await DocumentModel.findOneAndUpdate({ _id: documentId, userId }, { status: "DELETING" });
  if (!doc) throw new HttpError(404, "Document not found");

  try {
    await purgeDocument(userId, documentId);
    return true;
  } catch {
    console.error(`Cleanup failed for deleted document ${documentId}; the sweeper will retry`);
    return false;
  }
};

const sweepDeletingDocuments = async (): Promise<void> => {
  const stale = await DocumentModel.find(
    { status: "DELETING", updatedAt: { $lt: new Date(Date.now() - RETRY_AFTER_MS) } },
    { userId: 1 },
  ).lean();
  for (const d of stale) {
    try {
      await purgeDocument(String(d.userId), String(d._id));
    } catch {
      console.error(`Cleanup retry failed for deleted document ${d._id}`);
    }
  }
};

export const startDeletionSweeper = (): void => {
  const run = () => sweepDeletingDocuments().catch(() => console.error("Deletion sweep failed"));
  void run();
  setInterval(run, SWEEP_EVERY_MS).unref();
};
