import { fileURLToPath } from "node:url";
import { pool } from "../db/pool.js";
import { createEmbeddingProvider } from "../rag/index.js";
import { indexKnowledge } from "../rag/indexer.js";

const dir = fileURLToPath(new URL("../../knowledge/", import.meta.url));
const total = await indexKnowledge(createEmbeddingProvider(), dir);
console.log(`Indexados ${total} fragmentos`);
await pool.end();