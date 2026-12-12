export interface PageChunk {
  pageNumber: number;
  ordinal: number;
  text: string;
}

export interface ChunkOptions {
  size?: number;
  overlap?: number;
}
