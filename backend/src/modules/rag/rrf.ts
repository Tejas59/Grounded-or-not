export const rrf = (lists: string[][], k = 60): { id: string; score: number }[] => {
  const scores = new Map<string, number>();
  for (const list of lists) {
    [...new Set(list)].forEach((id, i) => {
      scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1));
    });
  }
  return [...scores]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
};
