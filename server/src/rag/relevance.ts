export function filterRelevant<T extends { similitud: number }>(
  hits: T[],
  minSimilarity: number
): T[] {
  return hits.filter((h) => h.similitud >= minSimilarity);
}