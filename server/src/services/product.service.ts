import * as repo from "../repositories/product.repository.js";

export async function listProducts(query?: string) {
  const products = query?.trim() ? await repo.search(query.trim()) : await repo.findAll();
  return products.map((p) => ({
    ...p,
    precio: Number(p.precio),
    disponible: p.stock > 0,
  }));
}