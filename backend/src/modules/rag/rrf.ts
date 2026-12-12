/**
 * Reciprocal Rank Fusion: merges ranked lists of chunk ids using rank positions,
 * not raw scores (dense and sparse scores are on different scales).
 * score(id) = Σ over lists of 1 / (k + rank), rank starting at 1.
 */
export function rrf(lists: string[][], k = 60): { id: string; score: number }[] {
  const scores = new Map<string, number>();
  for (const list of lists) {
    [...new Set(list)].forEach((id, i) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1));
    });
  }
  return [...scores]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
