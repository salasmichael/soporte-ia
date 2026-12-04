import { pool } from "../db/pool.js";
import type { ConversationStore, StoredConversation } from "../services/stores.js";

interface ConversationRow {
  id: number;
  customer_id: number | null;
  escalada: boolean;
}

const toConversation = (r: ConversationRow): StoredConversation => ({
  id: r.id,
  customerId: r.customer_id,
  escalada: r.escalada,
});

export const conversationStore: ConversationStore = {
  async create(customerId) {
    const { rows } = await pool.query<ConversationRow>(
      "INSERT INTO conversations (customer_id) VALUES ($1) RETURNING id, customer_id, escalada",
      [customerId ?? null]
    );
    return toConversation(rows[0]);
  },

  async find(id) {
    const { rows } = await pool.query<ConversationRow>(
      "SELECT id, customer_id, escalada FROM conversations WHERE id = $1",
      [id]
    );
    return rows[0] ? toConversation(rows[0]) : null;
  },

  async recentMessages(conversationId, limit) {
    // Los últimos N en orden cronológico: se toman al revés y se reordenan.
    const { rows } = await pool.query<{ rol: string; contenido: string }>(
      `SELECT rol, contenido FROM (
         SELECT id, rol, contenido FROM messages
         WHERE conversation_id = $1
         ORDER BY id DESC
         LIMIT $2
       ) recientes
       ORDER BY id ASC`,
      [conversationId, limit]
    );
    return rows.map((r) => ({
      role: r.rol === "assistant" ? ("assistant" as const) : ("user" as const),
      content: r.contenido,
    }));
  },

  async appendTurn(conversationId, { user, assistant, metadata }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO messages (conversation_id, rol, contenido) VALUES ($1, 'user', $2)",
        [conversationId, user]
      );
      await client.query(
        "INSERT INTO messages (conversation_id, rol, contenido, metadata) VALUES ($1, 'assistant', $2, $3::jsonb)",
        [conversationId, assistant, JSON.stringify(metadata)]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async appendAssistantNote(conversationId, content) {
    await pool.query(
      "INSERT INTO messages (conversation_id, rol, contenido) VALUES ($1, 'assistant', $2)",
      [conversationId, content]
    );
  },

  async markEscalated(conversationId) {
    await pool.query("UPDATE conversations SET escalada = true WHERE id = $1", [conversationId]);
  },
};