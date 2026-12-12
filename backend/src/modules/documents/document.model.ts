import { Schema, model, Types, type InferSchemaType } from "mongoose";

export const DOCUMENT_STATUSES = ["PROCESSING", "READY", "FAILED", "DELETING"] as const;

/** Logical document. Chats reference this; versions are the physical uploads. */
const documentSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true },
    status: { type: String, enum: DOCUMENT_STATUSES, default: "PROCESSING" },
    activeVersionId: { type: Types.ObjectId, ref: "DocumentVersion", default: null },
    pendingVersionId: { type: Types.ObjectId, ref: "DocumentVersion", default: null },
    error: { type: String, default: null }, // user-safe message from the last failed version
  },
  { timestamps: true },
);
documentSchema.index({ userId: 1, status: 1 });

/** Immutable upload of a document. */
const versionSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    documentId: { type: Types.ObjectId, ref: "Document", required: true },
    versionNumber: { type: Number, required: true },
    checksum: { type: String, required: true }, // SHA-256 of the PDF bytes
    originalFilename: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    pageCount: { type: Number, default: null },
    chunkCount: { type: Number, default: null },
    // Recorded so a model or chunker change can tell which versions need re-indexing.
    embeddingModel: { type: String, default: null },
    chunkerVersion: { type: Number, default: null },
    status: { type: String, enum: ["PROCESSING", "READY", "FAILED"], default: "PROCESSING" },
    error: { type: String, default: null },
    // Renewed while an instance is working on this version; an expired lease means it died.
    leaseUntil: { type: Date, default: null },
  },
  { timestamps: true },
);
versionSchema.index({ documentId: 1, versionNumber: 1 }, { unique: true });
versionSchema.index({ userId: 1, checksum: 1 });

/** Canonical chunk text. Pinecone only holds vectors and is never trusted for auth. */
const chunkSchema = new Schema(
  {
    _id: { type: String }, // deterministic: `${versionId}:${page}:${ordinal}`
    userId: { type: Types.ObjectId, ref: "User", required: true },
    documentId: { type: Types.ObjectId, ref: "Document", required: true },
    versionId: { type: Types.ObjectId, ref: "DocumentVersion", required: true, index: true },
    pageNumber: { type: Number, required: true }, // 1-based
    ordinal: { type: Number, required: true }, // 0-based within the page
    text: { type: String, required: true },
  },
  { timestamps: true },
);
chunkSchema.index({ userId: 1, versionId: 1 });

export type DocumentDoc = InferSchemaType<typeof documentSchema>;
export const DocumentModel = model("Document", documentSchema);
export const DocumentVersion = model("DocumentVersion", versionSchema);
export const Chunk = model("Chunk", chunkSchema);
