import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chunkText, type ChunkOptions } from "./chunker.js";

export interface LoadedChunk {
  documento: string;
  chunkIndex: number;
  contenido: string;
}

export const DEFAULT_CHUNK_OPTIONS: ChunkOptions = { maxChars: 600, overlap: 100 };

export async function loadChunks(
  dir: string,
  options: ChunkOptions = DEFAULT_CHUNK_OPTIONS
): Promise<LoadedChunk[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".md")).sort();
  const out: LoadedChunk[] = [];
  for (const file of files) {
    const text = await readFile(path.join(dir, file), "utf8");
    const documento = path.basename(file, ".md");
    chunkText(text, options).forEach((contenido, chunkIndex) =>
      out.push({ documento, chunkIndex, contenido })
    );
  }
  return out;
}