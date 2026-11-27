import * as repo from "../repositories/knowledge.repository.js";
import type { EmbeddingProvider } from "./embeddings.js";
import { loadChunks } from "./loader.js";

const BATCH_SIZE = 50;

export async function indexKnowledge(embeddings: EmbeddingProvider, dir: string): Promise<number> {
  const chunks = await loadChunks(dir);
  if (chunks.length === 0) throw new Error(`No hay archivos .md en ${dir}`);

  // Se antepone el nombre del documento: un fragmento suelto como "El reembolso tarda..."
  // se entiende mejor con ese contexto. Lo que se guarda y se muestra sigue siendo el fragmento.
  const textos = chunks.map((c) => `${c.documento}\n\n${c.contenido}`);

  const vectores: number[][] = [];
  for (let i = 0; i < textos.length; i += BATCH_SIZE) {
    vectores.push(...(await embeddings.embed(textos.slice(i, i + BATCH_SIZE), "document")));
  }

  // Primero se calculan todos los embeddings y solo después se borra:
  // si la API falla, la base anterior queda intacta.
  await repo.clear();
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    await repo.insertChunk(c.documento, c.chunkIndex, c.contenido, vectores[i]);
  }
  return chunks.length;
}