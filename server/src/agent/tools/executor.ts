import type { ToolCall, ToolResult } from "../../llm/provider.js";
import type { Tool, ToolContext } from "./types.js";

export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  ms: number;
}

export interface ToolExecution {
  result: ToolResult;
  trace: ToolTrace;
}

export function failedExecution(
  call: ToolCall,
  message: string,
  extra: Record<string, unknown> = {},
  startedAt = Date.now()
): ToolExecution {
  return {
    result: { id: call.id, name: call.name, isError: true, result: { error: message, ...extra } },
    trace: { name: call.name, args: call.args, ok: false, ms: Date.now() - startedAt },
  };
}

export async function executeToolCall(
  tools: Tool[],
  call: ToolCall,
  ctx: ToolContext
): Promise<ToolExecution> {
  const startedAt = Date.now();

  const tool = tools.find((t) => t.name === call.name);
  if (!tool) return failedExecution(call, `La herramienta "${call.name}" no existe`, {}, startedAt);

  // Lo que pide el modelo es una entrada NO confiable: se valida igual que un request HTTP.
  const parsed = tool.schema.safeParse(call.args);
  if (!parsed.success) {
    return failedExecution(
      call,
      "Argumentos inválidos",
      { detalles: parsed.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`) },
      startedAt
    );
  }

  try {
    const output = await tool.execute(parsed.data, ctx);
    return {
      result: { id: call.id, name: call.name, isError: false, result: output },
      trace: { name: call.name, args: call.args, ok: true, ms: Date.now() - startedAt },
    };
  } catch (err) {
    // El detalle real se queda en el log del servidor; al modelo solo llega un mensaje genérico.
    console.error(`Error ejecutando la herramienta ${call.name}:`, err);
    return failedExecution(call, "La herramienta falló al ejecutarse", {}, startedAt);
  }
}