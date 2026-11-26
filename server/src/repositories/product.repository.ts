import { pool } from "../db/pool.js";

export interface Product {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio: string; // NUMERIC llega como string desde pg
  stock: number;
}

export async function findAll(): Promise<Product[]> {
  const { rows } = await pool.query<Product>(
    "SELECT id, nombre, descripcion, precio, stock FROM products ORDER BY id"
  );
  return rows;
}

export async function search(query: string): Promise<Product[]> {
  const { rows } = await pool.query<Product>(
    `SELECT id, nombre, descripcion, precio, stock
     FROM products
     WHERE nombre ILIKE $1 OR descripcion ILIKE $1
     ORDER BY id`,
    [`%${query}%`]
  );
  return rows;
}