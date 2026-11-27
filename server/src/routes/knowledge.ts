import { Router } from "express";
import { z } from "zod";
import type { EmbeddingProvider } from "../rag/embeddings.js";
import * as repo from "../repositories/knowledge.repository.js";

const querySchema = z.object({
  q: z.string().min(1).max(300),
  k: z.coerce.number().int().min(1).max(10).default(3),
});

export function createKnowledgeRouter(embeddings: EmbeddingProvider) {
  const router = Router();

  router.get("/search", async (req, res, next) => {
    try {
      const { q, k } = querySchema.parse(req.query);
      const [vector] = await embeddings.embed([q], "query");
      res.json(await repo.searchSimilar(vector, k));
    } catch (err) {
      next(err);
    }
  });

  return router;
}