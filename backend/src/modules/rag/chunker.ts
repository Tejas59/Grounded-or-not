import { Document } from "@langchain/core/documents";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { PdfPage } from "../../types/pdf";
import type { PageChunk, ChunkOptions } from "../../types/chunking";

const SEPARATORS = ["\n\n", "\n", ". ", " ", ""];
const HAS_CONTENT = /[\p{L}\p{N}]/u;

export const CHUNK_SIZE = 1200;
export const CHUNK_OVERLAP = 200;

export const chunkPages = async (
  pages: PdfPage[],
  { size = CHUNK_SIZE, overlap = CHUNK_OVERLAP }: ChunkOptions = {},
): Promise<PageChunk[]> => {
  if (overlap >= size) throw new Error("overlap must be smaller than size");
  const splitter = new RecursiveCharacterTextSplitter({ chunkSize: size, chunkOverlap: overlap, separators: SEPARATORS });

  const pageDocs = pages.map((p) => new Document({ pageContent: p.text, metadata: { pageNumber: p.pageNumber } }));
  const pieces = await splitter.splitDocuments(pageDocs);

  const nextOrdinal = new Map<number, number>();
  const chunks: PageChunk[] = [];
  for (const piece of pieces) {
    const text = piece.pageContent.trim();
    if (!HAS_CONTENT.test(text)) continue;
    const pageNumber = Number(piece.metadata.pageNumber);
    const ordinal = nextOrdinal.get(pageNumber) ?? 0;
    nextOrdinal.set(pageNumber, ordinal + 1);
    chunks.push({ pageNumber, ordinal, text });
  }
  return chunks;
};
