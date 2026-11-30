import type { z } from "zod";

// Lo que el modelo NO decide: quién es el cliente. Viene de la sesión.
export interface ToolContext {
  customerId?: number;
}

export interface Tool<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  schema: S;
  execute(args: z.infer<S>, ctx: ToolContext): Promise<unknown>;
}