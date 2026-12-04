import { pool } from "../db/pool.js";

// Crea un ticket de escalamiento salvo que el cliente ya tenga uno reciente:
// evita duplicados si el modelo insiste o el cliente reenvía el mensaje.
export async function createEscalationIfNone(
  customerId: number,
  detalle: string,
  windowMinutes: number
): Promise<{ id: number; nuevo: boolean }> {
  const inserted = await pool.query<{ id: number }>(
    `INSERT INTO tickets (customer_id, asunto, detalle, estado)
     SELECT $1::int, 'Escalamiento a agente humano', $2::text, 'escalado'
     WHERE NOT EXISTS (
       SELECT 1 FROM tickets
       WHERE customer_id = $1::int
         AND estado = 'escalado'
         AND created_at > now() - make_interval(mins => $3::int)
     )
     RETURNING id`,
    [customerId, detalle, windowMinutes]
  );
  if (inserted.rows[0]) return { id: inserted.rows[0].id, nuevo: true };

  const { rows } = await pool.query<{ id: number }>(
    `SELECT id FROM tickets
     WHERE customer_id = $1 AND estado = 'escalado'
     ORDER BY created_at DESC
     LIMIT 1`,
    [customerId]
  );
  return { id: rows[0].id, nuevo: false };
}

export async function createTicket(customerId: number, asunto: string, detalle: string): Promise<number> {
  const { rows } = await pool.query<{ id: number }>(
    "INSERT INTO tickets (customer_id, asunto, detalle) VALUES ($1, $2, $3) RETURNING id",
    [customerId, asunto, detalle]
  );
  return rows[0].id;
}