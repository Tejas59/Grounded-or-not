import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import type { PdfPage } from "../../types/pdf";
import type { ChunkOptions, OpenTable, PageChunk, TableBlock, TableSpan } from "../../types/chunking";
import { analyzePage } from "./tables";

const SEPARATORS = ["\n\n", "\n", ". ", " ", ""];
const OVERVIEW_SEPARATORS = ["\n", "; ", ", ", " ", ""];
const HAS_CONTENT = /[\p{L}\p{N}]/u;
const MAX_CATEGORIES = 12;
const KEYS_PER_LINE = 60;

export const CHUNK_SIZE = 1200;
const CHUNK_OVERLAP = 200;

const markdownRow = (cells: string[]) => `| ${cells.map((c) => c.replace(/\|/g, "/")).join(" | ")} |`;

const tableHeading = ({ title, continued }: Pick<TableBlock, "title" | "continued">) =>
  `Table${title ? `: ${title}` : ""}${continued ? " (continued)" : ""}`;

const tableChunks = async (table: TableBlock, size: number, splitter: RecursiveCharacterTextSplitter) => {
  const head = [tableHeading(table), markdownRow(table.header), markdownRow(table.header.map(() => "---"))].join("\n");
  if (table.rows.length === 0) return [head];

  const out: string[] = [];
  let body: string[] = [];
  const flush = () => {
    if (body.length) out.push(`${head}\n${body.join("\n")}`);
    body = [];
  };
  for (const cells of table.rows) {
    const row = markdownRow(cells);
    if (head.length + 1 + row.length > size) {
      flush();
      for (const part of await splitter.splitText(row)) out.push(`${head}\n${part}`);
      continue;
    }
    if (head.length + 1 + [...body, row].join("\n").length > size) flush();
    body.push(row);
  }
  flush();
  return out;
};

const overviewText = (span: TableSpan): string => {
  const pages = span.firstPage === span.lastPage ? `page ${span.firstPage}` : `pages ${span.firstPage}-${span.lastPage}`;
  const key = span.header[0]!;
  const aligned = span.rows.filter((r) => r.length === span.header.length && r[0]);
  const lines = [
    `Table overview: ${span.title ?? "untitled table"} (${pages}, ${span.rows.length} rows)`,
    `Columns: ${span.header.join(" | ")}`,
  ];
  for (let c = 1; c < span.header.length; c++) {
    const groups = new Map<string, string[]>();
    for (const row of aligned) groups.set(row[c]!, [...(groups.get(row[c]!) ?? []), row[0]!]);
    if (groups.size < 2 || groups.size > MAX_CATEGORIES || groups.size > aligned.length / 2) continue;
    for (const [value, keys] of groups) lines.push(`${span.header[c]} = ${value} (${keys.length}): ${keys.join(", ")}`);
  }
  const keys = span.rows.map((r) => r[0]).filter(Boolean);
  for (let i = 0; i < keys.length; i += KEYS_PER_LINE) {
    const part = keys.slice(i, i + KEYS_PER_LINE);
    lines.push(`All ${key} values (${i + 1}-${i + part.length} of ${keys.length}): ${part.join(", ")}`);
  }
  return lines.join("\n");
};

export const chunkPages = async (
  pages: PdfPage[],
  { size = CHUNK_SIZE, overlap = CHUNK_OVERLAP }: ChunkOptions = {},
): Promise<PageChunk[]> => {
  if (overlap >= size) throw new Error("overlap must be smaller than size");
  const splitter = new RecursiveCharacterTextSplitter({ chunkSize: size, chunkOverlap: overlap, separators: SEPARATORS });
  const overviewSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: size,
    chunkOverlap: 0,
    separators: OVERVIEW_SEPARATORS,
  });

  const chunks: PageChunk[] = [];
  const nextOrdinal = new Map<number, number>();
  const push = (pageNumber: number, raw: string) => {
    const text = raw.trim();
    if (!HAS_CONTENT.test(text)) return;
    const ordinal = nextOrdinal.get(pageNumber) ?? 0;
    nextOrdinal.set(pageNumber, ordinal + 1);
    chunks.push({ pageNumber, ordinal, text });
  };

  const spans: TableSpan[] = [];
  let open: OpenTable | null = null;
  let openSpan: TableSpan | null = null;
  let previousPage = 0;

  for (const page of pages) {
    const layout = analyzePage(page.text, page.pageNumber === previousPage + 1 ? open : null);
    previousPage = page.pageNumber;

    for (const piece of await splitter.splitText(layout.prose)) push(page.pageNumber, piece);

    for (const table of layout.tables) {
      let span: TableSpan | null = table.continued ? openSpan : null;
      if (!span) {
        span = { title: table.title, header: table.header, rows: [], firstPage: page.pageNumber, lastPage: page.pageNumber, chunkCount: 0 };
        spans.push(span);
      }
      span.rows.push(...table.rows);
      span.lastPage = page.pageNumber;
      for (const text of await tableChunks(table, size, splitter)) {
        push(page.pageNumber, text);
        span.chunkCount++;
      }
      openSpan = span;
    }

    const last = layout.tables.at(-1);
    open = layout.endsWithTable && last ? { title: last.title, header: last.header } : null;
    if (!open) openSpan = null;
  }

  for (const span of spans) {
    if (span.chunkCount < 2) continue;
    const overview = overviewText(span);
    const heading = overview.split("\n")[0]!;
    const [first, ...rest] = await overviewSplitter.splitText(overview);
    if (first) push(span.firstPage, first);
    for (const part of rest) push(span.firstPage, `${heading}\n${part.replace(/^[;,]\s*/, "")}`);
  }
  return chunks;
};
