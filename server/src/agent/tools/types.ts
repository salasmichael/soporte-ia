import type { z } from "zod";

export interface ToolSource {
  documento: string;
  similitud: number;
}

export interface ToolContext {
  // Lo que el modelo NO decide: quién es el cliente. Viene de la sesión.
  customerId?: number;
  // Las herramientas de conocimiento anotan aquí de dónde salió la información.
  sources?: ToolSource[];
}

export interface Tool<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  schema: S;
  execute(args: z.infer<S>, ctx: ToolContext): Promise<unknown>;
}