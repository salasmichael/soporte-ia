import * as repo from "../repositories/knowledge.repository.js";
import type { EmbeddingProvider } from "./embeddings.js";
import { filterRelevant } from "./relevance.js";

export type Retriever = (query: string) => Promise<repo.KnowledgeHit[]>;

export function createRetriever(
  embeddings: EmbeddingProvider,
  opts: { k: number; minSimilarity: number }
): Retriever {
  return async (query) => {
    const [vector] = await embeddings.embed([query], "query");
    const hits = await repo.searchSimilar(vector, opts.k);
    return filterRelevant(hits, opts.minSimilarity);
  };
}