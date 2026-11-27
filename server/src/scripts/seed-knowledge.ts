import { pool } from "../db/pool.js";
import { DOCUMENTS } from "../rag/documents.js";
import { createEmbeddingProvider } from "../rag/index.js";
import * as repo from "../repositories/knowledge.repository.js";

const provider = createEmbeddingProvider();
const vectores = await provider.embed(DOCUMENTS.map((d) => d.contenido), "document");

await repo.clear();
for (let i = 0; i < DOCUMENTS.length; i++) {
  await repo.insertChunk(DOCUMENTS[i].documento, DOCUMENTS[i].contenido, vectores[i]);
}

console.log(`Indexados ${DOCUMENTS.length} fragmentos`);
await pool.end();