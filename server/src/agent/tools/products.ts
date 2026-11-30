import { z } from "zod";
import { listProducts } from "../../services/product.service.js";
import type { Tool } from "./types.js";

const schema = z.object({
  query: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe("Palabra o frase a buscar en el nombre o la descripción, por ejemplo 'mouse' o 'teclado'"),
});

export const buscarProductos: Tool<typeof schema> = {
  name: "buscar_productos",
  description:
    "Busca productos del catálogo por nombre o descripción y devuelve su precio y disponibilidad reales. " +
    "Úsala siempre que pregunten por un producto, su precio o si hay stock.",
  schema,
  async execute({ query }) {
    const products = await listProducts(query);
    return {
      total: products.length,
      productos: products.slice(0, 5).map((p) => ({
        id: p.id,
        nombre: p.nombre,
        descripcion: p.descripcion,
        precio: p.precio,
        stock: p.stock,
        disponible: p.disponible,
      })),
    };
  },
};