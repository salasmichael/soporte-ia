export type EmbeddingKind = "document" | "query";

export interface EmbeddingProvider {
  readonly dimensions: number;
  embed(texts: string[], kind: EmbeddingKind): Promise<number[][]>;
}