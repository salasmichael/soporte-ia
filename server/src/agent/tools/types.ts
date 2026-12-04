import type { z } from "zod";
import type { ActionStore } from "../../services/stores.js";

export interface ToolSource {
  documento: string;
  similitud: number;
}

// Una acción que el cliente debe confirmar antes de que se ejecute.
export interface Proposal {
  id: string;
  tool: string;
  resumen: string;
  expiresAt: string;
}

export interface ToolContext {
  // Lo que el modelo NO decide: quién es el cliente y en qué conversación está. Viene de la sesión.
  customerId?: number;
  conversationId?: number;
  // Las herramientas anotan aquí de dónde salió la información y qué acciones quedaron pendientes.
  sources?: ToolSource[];
  proposals?: Proposal[];
  actions?: ActionStore;
}

export interface Tool<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  schema: S;
  // Si existe, el modelo NO puede ejecutar la herramienta: solo proponerla.
  // Se ejecuta cuando el cliente confirma fuera del chat (POST /actions/:id/confirm).
  requiresConfirmation?: { summarize(args: z.infer<S>): string };
  execute(args: z.infer<S>, ctx: ToolContext): Promise<unknown>;
}