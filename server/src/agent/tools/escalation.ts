import { z } from "zod";
import type { Tool } from "./types.js";

export const ESCALATION_TOOL = "escalar_a_humano";

const schema = z.object({
  motivo: z
    .string()
    .trim()
    .min(5)
    .max(300)
    .describe("Resumen breve de por qué se deriva a una persona: qué necesita el cliente o por qué está molesto"),
});

export type EscalateFn = (customerId: number, motivo: string) => Promise<{ ticketId: number; nuevo: boolean }>;

export function createEscalationTool(escalate: EscalateFn): Tool<typeof schema> {
  return {
    name: ESCALATION_TOOL,
    description:
      "Deriva la conversación a un agente humano de soporte. Úsala cuando el cliente lo pida, esté claramente " +
      "molesto o frustrado, el tema sea sensible (fraude, disputas de pago, asuntos legales) o no puedas " +
      "resolver su problema con tus herramientas.",
    schema,
    async execute({ motivo }, ctx) {
      if (ctx.customerId === undefined) {
        return {
          escalado: false,
          mensaje: "El cliente no ha iniciado sesión y sin sesión no hay forma de contactarlo. Pídele que inicie sesión para derivarlo.",
        };
      }
      const { ticketId, nuevo } = await escalate(ctx.customerId, motivo);
      return {
        escalado: true,
        ticketId,
        mensaje: nuevo
          ? "Caso derivado a un agente humano."
          : "El caso ya había sido derivado hace poco a un agente humano.",
      };
    },
  };
}