import { pool } from "../db/pool.js";
import type { ActionStore, PendingAction } from "../services/stores.js";

interface ActionRow {
  id: string;
  customer_id: number;
  conversation_id: number | null;
  tool: string;
  args: Record<string, unknown>;
  resumen: string;
  expires_at: Date;
}

const COLUMNS = "id, customer_id, conversation_id, tool, args, resumen, expires_at";

const toAction = (r: ActionRow): PendingAction => ({
  id: r.id,
  customerId: r.customer_id,
  conversationId: r.conversation_id ?? undefined,
  tool: r.tool,
  args: r.args,
  resumen: r.resumen,
  expiresAt: r.expires_at,
});

export function createActionStore(ttlMinutes: number): ActionStore {
  return {
    async create(input) {
      const args = JSON.stringify(input.args);

      const existing = await pool.query<ActionRow>(
        `SELECT ${COLUMNS} FROM pending_actions
         WHERE customer_id = $1 AND tool = $2 AND args = $3::jsonb
           AND estado = 'pendiente' AND expires_at > now()
         ORDER BY created_at DESC
         LIMIT 1`,
        [input.customerId, input.tool, args]
      );
      if (existing.rows[0]) return toAction(existing.rows[0]);

      const { rows } = await pool.query<ActionRow>(
        `INSERT INTO pending_actions (customer_id, conversation_id, tool, args, resumen, expires_at)
         VALUES ($1, $2, $3, $4::jsonb, $5, now() + make_interval(mins => $6::int))
         RETURNING ${COLUMNS}`,
        [input.customerId, input.conversationId ?? null, input.tool, args, input.resumen, ttlMinutes]
      );
      return toAction(rows[0]);
    },

    async claim(id, customerId) {
      // Una sola sentencia: comprobar y marcar a la vez evita que un doble clic ejecute dos veces.
      const { rows } = await pool.query<ActionRow>(
        `UPDATE pending_actions SET estado = 'confirmada'
         WHERE id = $1 AND customer_id = $2 AND estado = 'pendiente' AND expires_at > now()
         RETURNING ${COLUMNS}`,
        [id, customerId]
      );
      return rows[0] ? toAction(rows[0]) : null;
    },

    async markFailed(id) {
      await pool.query("UPDATE pending_actions SET estado = 'fallida' WHERE id = $1", [id]);
    },

    async cancel(id, customerId) {
      const { rowCount } = await pool.query(
        `UPDATE pending_actions SET estado = 'cancelada'
         WHERE id = $1 AND customer_id = $2 AND estado = 'pendiente' AND expires_at > now()`,
        [id, customerId]
      );
      return (rowCount ?? 0) > 0;
    },
  };
}