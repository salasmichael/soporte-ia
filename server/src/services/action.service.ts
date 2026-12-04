import type { Tool } from "../agent/tools/types.js";
import type { ActionStore, ConversationStore } from "./stores.js";

export interface ActionDeps {
  store: ActionStore;
  tools: Tool[];
  conversations: ConversationStore;
}

export type ConfirmOutcome =
  | { status: "done"; result: unknown }
  | { status: "unavailable" } // no existe, ya se usó, expiró o no es de este cliente
  | { status: "failed" };

export async function confirmAction(deps: ActionDeps, id: string, customerId: number): Promise<ConfirmOutcome> {
  // Se "reclama" primero, de forma atómica: dos clics seguidos no ejecutan dos veces.
  const action = await deps.store.claim(id, customerId);
  if (!action) return { status: "unavailable" };

  const tool = deps.tools.find((t) => t.name === action.tool);
  // Los argumentos guardados se validan de nuevo antes de ejecutar.
  const parsed = tool?.schema.safeParse(action.args);
  if (!tool || !parsed?.success) {
    await deps.store.markFailed(id);
    return { status: "failed" };
  }

  let result: unknown;
  try {
    // Se ejecuta con el cliente de la CONFIRMACIÓN, no con datos que vengan del modelo.
    result = await tool.execute(parsed.data, { customerId });
  } catch (err) {
    console.error(`Error ejecutando la acción confirmada ${action.tool}:`, err);
    await deps.store.markFailed(id);
    return { status: "failed" };
  }

  // Deja constancia en la conversación para que el agente sepa que ya ocurrió.
  if (action.conversationId !== undefined) {
    try {
      await deps.conversations.appendAssistantNote(
        action.conversationId,
        `Acción confirmada por el cliente y ejecutada: ${action.resumen}`
      );
    } catch (err) {
      console.error("No se pudo registrar la confirmación en la conversación:", err);
    }
  }
  return { status: "done", result };
}

export async function cancelAction(deps: ActionDeps, id: string, customerId: number): Promise<boolean> {
  return deps.store.cancel(id, customerId);
}