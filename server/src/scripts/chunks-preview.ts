import { fileURLToPath } from "node:url";
import { loadChunks } from "../rag/loader.js";

const dir = fileURLToPath(new URL("../../knowledge/", import.meta.url));
const chunks = await loadChunks(dir);

for (const c of chunks) {
  console.log(`--- ${c.documento} #${c.chunkIndex} (${c.contenido.length} caracteres) ---`);
  console.log(c.contenido, "\n");
}
console.log(`Total: ${chunks.length} fragmentos`);