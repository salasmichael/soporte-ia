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

function okExecution(call: ToolCall, output: unknown, startedAt: number): ToolExecution {
  return {
    result: { id: call.id, name: call.name, isError: false, result: output },
    trace: { name: call.name, args: call.args, ok: true, ms: Date.now() - startedAt },
  };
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

// El modelo pide una acción con efectos: NO se ejecuta. Se guarda como propuesta
// y solo el cliente puede confirmarla, fuera del chat.
async function propose(
  tool: Tool,
  args: unknown,
  call: ToolCall,
  ctx: ToolContext,
  startedAt: number
): Promise<ToolExecution> {
  if (ctx.customerId === undefined) {
    return okExecution(
      call,
      { propuesta: false, mensaje: "El cliente no ha iniciado sesión: pídele que inicie sesión para registrar solicitudes." },
      startedAt
    );
  }
  if (!ctx.actions) {
    return failedExecution(call, "Las acciones con confirmación no están disponibles", {}, startedAt);
  }

  const action = await ctx.actions.create({
    customerId: ctx.customerId,
    conversationId: ctx.conversationId,
    tool: tool.name,
    args: args as Record<string, unknown>,
    // El resumen lo escribe el CÓDIGO a partir de los argumentos, no el modelo:
    // lo que el cliente confirma es exactamente lo que se ejecutará.
    resumen: tool.requiresConfirmation!.summarize(args),
  });
  ctx.proposals?.push({
    id: action.id,
    tool: action.tool,
    resumen: action.resumen,
    expiresAt: action.expiresAt.toISOString(),
  });

  return okExecution(
    call,
    {
      estado: "pendiente_de_confirmacion",
      resumen: action.resumen,
      mensaje:
        "La acción NO se ha ejecutado todavía. Dile al cliente que revise el resumen y la confirme con el botón de " +
        "confirmación. No afirmes que ya está hecha. Si responde 'sí' por el chat, recuérdale que debe usar el botón.",
    },
    startedAt
  );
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
    if (tool.requiresConfirmation) return await propose(tool, parsed.data, call, ctx, startedAt);
    return okExecution(call, await tool.execute(parsed.data, ctx), startedAt);
  } catch (err) {
    // El detalle real se queda en el log del servidor; al modelo solo llega un mensaje genérico.
    console.error(`Error ejecutando la herramienta ${call.name}:`, err);
    return failedExecution(call, "La herramienta falló al ejecutarse", {}, startedAt);
  }
}