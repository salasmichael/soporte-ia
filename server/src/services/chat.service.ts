import { z } from "zod";
import { windowHistory } from "../agent/history.js";
import { SYSTEM_PROMPT, sessionNote } from "../agent/prompts.js";
import { runAgentTurn } from "../agent/run.js";
import type { Proposal, Tool, ToolSource } from "../agent/tools/types.js";
import type { LLMProvider } from "../llm/provider.js";
import type { ActionStore, ConversationStore } from "./stores.js";

export const chatInputSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  // Sin conversationId se abre una conversación nueva; con él se continúa (el servidor tiene el historial).
  conversationId: z.number().int().positive().optional(),
  // SOLO para pruebas: en un sistema real sale de la sesión autenticada, nunca del body.
  customerId: z.number().int().positive().optional(),
});

export type ChatInput = z.infer<typeof chatInputSchema>;

export class ConversationNotFoundError extends Error {
  constructor() {
    super("Conversación no encontrada");
  }
}

export const ESCALATED_REPLY =
  "Tu caso ya fue derivado a un agente humano. Te contactará pronto y no necesitas repetir tu problema.";

export interface ChatDeps {
  provider: LLMProvider;
  tools: Tool[];
  conversations: ConversationStore;
  actions: ActionStore;
  maxHistory: number;
}

export async function chat(deps: ChatDeps, input: ChatInput) {
  const conversation =
    input.conversationId === undefined
      ? await deps.conversations.create(input.customerId)
      : await deps.conversations.find(input.conversationId);

  // Aislamiento: una conversación solo es accesible por su dueño. Si no coincide, responde
  // igual que si no existiera, para no revelar que el id es válido.
  if (!conversation || conversation.customerId !== (input.customerId ?? null)) {
    throw new ConversationNotFoundError();
  }

  // Una vez derivada a una persona, el bot deja de responder: cuesta cero y evita contradecir al agente.
  if (conversation.escalada) {
    await deps.conversations.appendTurn(conversation.id, {
      user: input.message,
      assistant: ESCALATED_REPLY,
      metadata: { fixedReply: "escalated" },
    });
    return {
      conversationId: conversation.id,
      reply: ESCALATED_REPLY,
      escalated: true,
      stoppedBy: undefined,
      pendingActions: [] as Proposal[],
      sources: [] as ToolSource[],
      toolCalls: [],
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      finishReason: undefined,
    };
  }

  const recent = await deps.conversations.recentMessages(conversation.id, deps.maxHistory);
  const messages = windowHistory([...recent, { role: "user", content: input.message }], deps.maxHistory);

  const sources: ToolSource[] = [];
  const proposals: Proposal[] = [];

  const result = await runAgentTurn({
    provider: deps.provider,
    tools: deps.tools,
    messages,
    system: SYSTEM_PROMPT + sessionNote(input.customerId),
    ctx: {
      customerId: input.customerId,
      conversationId: conversation.id,
      sources,
      proposals,
      actions: deps.actions,
    },
  });

  // Si el agente falló antes de llegar aquí, no se guarda nada y el cliente puede reintentar sin duplicados.
  await deps.conversations.appendTurn(conversation.id, {
    user: input.message,
    assistant: result.text,
    metadata: {
      toolCalls: result.trace,
      sources,
      pendingActions: proposals,
      usage: result.usage,
      escalated: result.escalated,
      stoppedBy: result.stoppedBy ?? null,
      finishReason: result.finishReason ?? null,
    },
  });
  if (result.escalated) await deps.conversations.markEscalated(conversation.id);

  return {
    conversationId: conversation.id,
    reply: result.text,
    escalated: result.escalated,
    stoppedBy: result.stoppedBy,
    pendingActions: proposals,
    sources,
    toolCalls: result.trace,
    usage: result.usage,
    finishReason: result.finishReason,
  };
}