import { pool } from "../db/pool.js";

export interface OrderItem {
  producto: string;
  cantidad: number;
}

export interface Order {
  id: number;
  customer_id: number;
  estado: string;
  total: string;
  created_at: Date;
  items: OrderItem[];
}

export async function findByIdForCustomer(
  orderId: number,
  customerId: number
): Promise<Order | null> {
  const { rows } = await pool.query<Order>(
    `SELECT o.id, o.customer_id, o.estado, o.total, o.created_at,
            COALESCE(
              json_agg(json_build_object('producto', p.nombre, 'cantidad', oi.cantidad))
              FILTER (WHERE p.id IS NOT NULL), '[]'
            ) AS items
     FROM orders o
     LEFT JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN products p ON p.id = oi.product_id
     WHERE o.id = $1 AND o.customer_id = $2
     GROUP BY o.id`,
    [orderId, customerId]
  );
  return rows[0] ?? null;
}