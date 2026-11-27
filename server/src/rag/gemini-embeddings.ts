import { GoogleGenAI } from "@google/genai";
import type { EmbeddingKind, EmbeddingProvider } from "./embeddings.js";
import { normalize } from "./similarity.js";

export class GeminiEmbeddings implements EmbeddingProvider {
  private ai: GoogleGenAI;

  constructor(apiKey: string, private model: string, readonly dimensions: number) {
    this.ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 60_000 } });
  }

  async embed(texts: string[], kind: EmbeddingKind): Promise<number[][]> {
    const res = await this.ai.models.embedContent({
      model: this.model,
      contents: texts,
      config: {
        taskType: kind === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
        outputDimensionality: this.dimensions,
      },
    });

    const vectors = (res.embeddings ?? []).map((e) => normalize(e.values ?? []));
    if (vectors.length !== texts.length) {
      throw new Error(`Se esperaban ${texts.length} embeddings y llegaron ${vectors.length}`);
    }
    for (const v of vectors) {
      if (v.length !== this.dimensions) {
        throw new Error(`Dimensión inesperada: ${v.length} (esperada ${this.dimensions})`);
      }
    }
    return vectors;
  }
}