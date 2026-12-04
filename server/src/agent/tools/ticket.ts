import { z } from "zod";
import type { Tool } from "./types.js";

const schema = z.object({
  asunto: z.string().trim().min(5).max(120).describe("Título corto del reclamo o solicitud"),
  detalle: z
    .string()
    .trim()
    .min(10)
    .max(1000)
    .describe("Descripción clara del problema con los datos relevantes (número de pedido, producto, qué pasó)"),
});

export type CreateTicketFn = (customerId: number, asunto: string, detalle: string) => Promise<{ ticketId: number }>;

export function createTicketTool(createTicket: CreateTicketFn): Tool<typeof schema> {
  return {
    name: "crear_ticket",
    description:
      "Prepara un ticket de soporte para reclamos o solicitudes formales que no puedes resolver con tus otras " +
      "herramientas. IMPORTANTE: no crea el ticket al instante; deja una propuesta que el cliente debe confirmar " +
      "con un botón. Después un agente humano lo revisará.",
    schema,
    requiresConfirmation: {
      summarize: ({ asunto, detalle }) => `Crear ticket de soporte «${asunto}»: ${detalle}`,
    },
    // Solo se ejecuta cuando el cliente confirma (ver services/action.service.ts).
    async execute({ asunto, detalle }, ctx) {
      if (ctx.customerId === undefined) throw new Error("Se requiere un cliente identificado");
      const { ticketId } = await createTicket(ctx.customerId, asunto, detalle);
      return { creado: true, ticketId };
    },
  };
}