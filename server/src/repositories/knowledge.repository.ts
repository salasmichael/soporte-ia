import { pool } from "../db/pool.js";

export interface KnowledgeHit {
  documento: string;
  chunkIndex: number;
  contenido: string;
  similitud: number;
}

// pg no conoce el tipo vector: se envía como texto '[0.1,0.2,...]' y se castea en SQL
const toVector = (v: number[]) => `[${v.join(",")}]`;

export async function clear(): Promise<void> {
  await pool.query("TRUNCATE knowledge_chunks RESTART IDENTITY");
}

export async function insertChunk(
  documento: string,
  chunkIndex: number,
  contenido: string,
  embedding: number[]
) {
  await pool.query(
    `INSERT INTO knowledge_chunks (documento, chunk_index, contenido, embedding)
     VALUES ($1, $2, $3, $4::vector)`,
    [documento, chunkIndex, contenido, toVector(embedding)]
  );
}

export async function searchSimilar(embedding: number[], k: number): Promise<KnowledgeHit[]> {
  const { rows } = await pool.query<KnowledgeHit>(
    `SELECT documento, chunk_index AS "chunkIndex", contenido,
            1 - (embedding <=> $1::vector) AS similitud
     FROM knowledge_chunks
     ORDER BY embedding <=> $1::vector
     LIMIT $2`,
    [toVector(embedding), k]
  );
  return rows.map((r) => ({ ...r, similitud: Number(r.similitud) }));
}