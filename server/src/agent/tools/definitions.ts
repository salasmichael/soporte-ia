import { z } from "zod";
import type { ToolDef } from "../../llm/provider.js";
import type { Tool } from "./types.js";

// Una sola fuente de verdad: el esquema Zod valida los argumentos
// y además genera el JSON Schema que se le muestra al modelo.
export function toToolDefs(tools: Tool[]): ToolDef[] {
  return tools.map((t) => {
    const { $schema, ...parameters } = z.toJSONSchema(t.schema) as Record<string, unknown>;
    return { name: t.name, description: t.description, parameters };
  });
}