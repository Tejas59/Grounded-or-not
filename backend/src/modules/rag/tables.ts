import type { OpenTable, PageLayout, TableBlock } from "../../types/chunking";

const MIN_TABLE_LINES = 3;
const MIN_COLUMN_AGREEMENT = 0.6;
const MAX_MEDIAN_CELL_CHARS = 40;
const LEAD_LINES = 2;
const TRAIL_LINES = 2;
const TITLE_LOOKBACK = 3;
const MAX_TITLE_CHARS = 100;
const HEADING = /^(table\b|\d+(\.\d+)*\.?\s)/i;

const LIST_MARKER = /^([•●○◦▪■►–-]|\(?\d{1,2}[.)]|[a-z][.)])$/i;

const cellsOf = (line: string): string[] => {
  const cells = line
    .split("\t")
    .map((c) => c.trim())
    .filter(Boolean);
  if (cells.length >= 2 && LIST_MARKER.test(cells[0]!)) return [`${cells[0]} ${cells[1]}`, ...cells.slice(2)];
  return cells;
};

const findRuns = (cells: string[][]): { start: number; end: number }[] => {
  const runs: { start: number; end: number }[] = [];
  let start = -1;
  for (let i = 0; i <= cells.length; i++) {
    const multi = (cells[i]?.length ?? 0) >= 2;
    const wrapped = start >= 0 && cells[i]?.length === 1 && (cells[i + 1]?.length ?? 0) >= 2;
    if (multi || wrapped) {
      if (start < 0) start = i;
      continue;
    }
    if (start >= 0) runs.push({ start, end: i });
    start = -1;
  }
  return runs;
};

const tableColumns = (lines: string[][], minLines: number, required?: number): number | null => {
  const multi = lines.filter((c) => c.length >= 2);
  if (multi.length < minLines) return null;

  const counts = new Map<number, number>();
  for (const c of multi) counts.set(c.length, (counts.get(c.length) ?? 0) + 1);
  const [columns, freq] = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]!;
  if (required !== undefined && columns !== required) return null;
  if (freq / multi.length < MIN_COLUMN_AGREEMENT) return null;

  const lengths = multi.flat().map((c) => c.length).sort((a, b) => a - b);
  if (lengths[Math.floor(lengths.length / 2)]! > MAX_MEDIAN_CELL_CHARS) return null;
  return columns;
};

const toRows = (lines: string[][], columns: number): string[][] => {
  const rows: string[][] = [];
  for (const cells of lines) {
    const last = rows.at(-1);
    if (cells.length === 1 && last) {
      const widest = last.reduce((best, cell, i) => (cell.length > last[best]!.length ? i : best), 0);
      last[widest] += ` ${cells[0]}`;
      continue;
    }
    rows.push(cells.length > columns ? [...cells.slice(0, columns - 1), cells.slice(columns - 1).join(" ")] : [...cells]);
  }
  return rows;
};

const titleBefore = (lines: string[], cells: string[][], start: number): string | null => {
  const candidates: string[] = [];
  for (let i = start - 1; i >= 0 && candidates.length < TITLE_LOOKBACK; i--) {
    if (cells[i]!.length === 0) continue;
    if (cells[i]!.length > 1) break;
    candidates.push(lines[i]!.trim());
  }
  const short = candidates.filter((c) => c.length <= MAX_TITLE_CHARS);
  return short.find((c) => HEADING.test(c)) ?? short[0] ?? null;
};

const sameCells = (a: string[] | undefined, b: string[]) =>
  !!a && a.length === b.length && a.every((c, i) => c.toLowerCase() === b[i]!.toLowerCase());

export const analyzePage = (text: string, open: OpenTable | null): PageLayout => {
  const lines = text.split("\n");
  const cells = lines.map(cellsOf);
  const tables: TableBlock[] = [];

  for (const { start, end } of findRuns(cells)) {
    const runCells = cells.slice(start, end);

    if (open && tables.length === 0 && start <= LEAD_LINES) {
      const columns = tableColumns(runCells, 1, open.header.length);
      if (columns !== null) {
        const rows = toRows(runCells, columns);
        const body = sameCells(rows[0], open.header) ? rows.slice(1) : rows;
        tables.push({ title: open.title, header: open.header, rows: body, startLine: start, endLine: end, continued: true });
        continue;
      }
    }

    const columns = tableColumns(runCells, MIN_TABLE_LINES);
    if (columns === null) continue;
    const [header, ...rows] = toRows(runCells, columns);
    tables.push({
      title: titleBefore(lines, cells, start),
      header: header!,
      rows,
      startLine: start,
      endLine: end,
      continued: false,
    });
  }

  const tableLines = new Set(tables.flatMap((t) => Array.from({ length: t.endLine - t.startLine }, (_, i) => t.startLine + i)));
  const prose = lines
    .map((line, i) => (tableLines.has(i) ? "" : cells[i]!.join(" ")))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const last = tables.at(-1);
  const endsWithTable = !!last && lines.slice(last.endLine).filter((l) => l.trim()).length <= TRAIL_LINES;
  return { prose, tables, endsWithTable };
};
