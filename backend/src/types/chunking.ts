export interface PageChunk {
  pageNumber: number;
  ordinal: number;
  text: string;
}

export interface ChunkOptions {
  size?: number;
  overlap?: number;
}

export interface TableBlock {
  title: string | null;
  header: string[];
  rows: string[][];
  startLine: number;
  endLine: number;
  continued: boolean;
}

export interface OpenTable {
  title: string | null;
  header: string[];
}

export interface PageLayout {
  prose: string;
  tables: TableBlock[];
  endsWithTable: boolean;
}

export interface TableSpan {
  title: string | null;
  header: string[];
  rows: string[][];
  firstPage: number;
  lastPage: number;
  chunkCount: number;
}
