import { Schema, model, Types } from "mongoose";

/** A conversation. documentIds empty = "all my documents" (resolved at question time). */
const sessionSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, default: "New chat" },
    documentIds: [{ type: Schema.Types.ObjectId, ref: "Document" }],
  },
  { timestamps: true },
);
sessionSchema.index({ userId: 1, updatedAt: -1 });

/**
 * Citation snapshot, frozen when the answer was written: renaming a document or uploading a
 * new version never changes what an old answer says it was based on.
 */
const citationSchema = new Schema(
  {
    chunkId: { type: String, required: true },
    documentId: { type: Types.ObjectId, ref: "Document", required: true },
    documentTitle: { type: String, required: true },
    versionNumber: { type: Number, required: true },
    pageNumber: { type: Number, required: true },
    excerpt: { type: String, required: true },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    sessionId: { type: Types.ObjectId, ref: "ChatSession", required: true },
    userId: { type: Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true },
    citations: { type: [citationSchema], default: [] },
    insufficientEvidence: { type: Boolean, default: false },
  },
  { timestamps: true },
);
messageSchema.index({ sessionId: 1, createdAt: 1 });

export const ChatSession = model("ChatSession", sessionSchema);
export const Message = model("Message", messageSchema);
