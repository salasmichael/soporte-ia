import { env } from "../config/env.js";
import type { EmbeddingProvider } from "./embeddings.js";
import { GeminiEmbeddings } from "./gemini-embeddings.js";

export function createEmbeddingProvider(): EmbeddingProvider {
  switch (env.EMBEDDING_PROVIDER) {
    case "gemini": {
      if (!env.GEMINI_API_KEY) throw new Error("Defina GEMINI_API_KEY en .env");
      return new GeminiEmbeddings(env.GEMINI_API_KEY, env.EMBEDDING_MODEL, env.EMBEDDING_DIMENSIONS);
    }
    default:
      throw new Error(`Proveedor de embeddings no soportado: ${env.EMBEDDING_PROVIDER}`);
  }
}