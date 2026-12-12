/**
 * Page-preserving recursive chunker. A chunk never spans two pages, so every
 * citation points at exactly one page.
 *
 * Size: ~2000 chars ≈ 500 tokens. The ceiling comes from the sparse model
 * (pinecone-sparse-english-v0 reads at most 512 tokens), so a longer chunk would be
 * silently truncated for keyword search. Overlap ≈ 75 tokens keeps sentences that
 * straddle a boundary findable from either side.
 */

export interface PageChunk {
  pageNumber: number; // 1-based
  ordinal: number; // 0-based position within the page
  text: string;
}

export interface ChunkOptions {
  size?: number;
  overlap?: number;
}

const SEPARATORS = ["\n\n", "\n", ". ", " "];
const HAS_CONTENT = /[\p{L}\p{N}]/u;

/** Splits on the coarsest separator that works, keeping separators attached to the text. */
function splitRecursive(text: string, size: number, seps: string[]): string[] {
  if (text.length <= size) return [text];
  const [sep, ...rest] = seps;
  if (sep === undefined) {
    const out: string[] = [];
    for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
    return out;
  }
  const parts = text.split(sep).map((p, i, all) => (i < all.length - 1 ? p + sep : p));
  return parts.flatMap((p) => (p.length > size ? splitRecursive(p, size, rest) : [p]));
}

/** The last `overlap` characters of a chunk, starting at a word boundary. */
function overlapTail(text: string, overlap: number): string {
  if (overlap <= 0 || text.length <= overlap) return overlap > 0 ? text : "";
  const tail = text.slice(-overlap);
  const ws = tail.search(/\s/);
  return ws >= 0 ? tail.slice(ws + 1) : tail;
}

export function chunkPage(text: string, size: number, overlap: number): string[] {
  const pieces = splitRecursive(text, size, SEPARATORS);
  const chunks: string[] = [];
  let current = "";
  let fresh = 0; // characters added since the last emitted chunk (excludes carried overlap)
  for (const piece of pieces) {
    if (current.length + piece.length > size && fresh > 0) {
      chunks.push(current);
      const tail = overlapTail(current, overlap);
      current = tail.length + piece.length <= size ? tail : "";
      fresh = 0;
    }
    current += piece;
    fresh += piece.length;
  }
  if (fresh > 0) chunks.push(current);
  return chunks.map((c) => c.trim()).filter((c) => HAS_CONTENT.test(c));
}

export function chunkPages(pages: string[], { size = 2000, overlap = 300 }: ChunkOptions = {}): PageChunk[] {
  if (overlap >= size) throw new Error("overlap must be smaller than size");
  return pages.flatMap((text, i) =>
    chunkPage(text, size, overlap).map((chunk, ordinal) => ({ pageNumber: i + 1, ordinal, text: chunk })),
  );
}
