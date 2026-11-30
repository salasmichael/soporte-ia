import { z } from "zod";
import type { Retriever } from "../../rag/retriever.js";
import type { Tool } from "./types.js";

const schema = z.object({
  pregunta: z
    .string()
    .trim()
    .min(3)
    .max(300)
    .describe("Consulta completa y autónoma sobre una política de la tienda, por ejemplo 'plazo para devolver un producto'"),
});

export function createKnowledgeTool(retrieve: Retriever): Tool<typeof schema> {
  return {
    name: "buscar_en_base_conocimiento",
    description:
      "Busca en las políticas de la tienda (devoluciones, reembolsos, envíos, garantía, pagos, cancelaciones). " +
      "Úsala para cualquier pregunta sobre políticas o procedimientos. Devuelve fragmentos con su documento de origen.",
    schema,
    async execute({ pregunta }, ctx) {
      const hits = await retrieve(pregunta);
      if (hits.length === 0) {
        return { encontrado: false, mensaje: "No hay información relevante sobre eso en la base de conocimiento." };
      }
      for (const h of hits) {
        ctx.sources?.push({ documento: h.documento, similitud: Number(h.similitud.toFixed(3)) });
      }
      // El modelo recibe el contenido y el documento; la similitud es un detalle interno.
      return {
        encontrado: true,
        fragmentos: hits.map((h) => ({ documento: h.documento, contenido: h.contenido })),
      };
    },
  };
}