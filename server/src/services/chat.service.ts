import { z } from "zod";
import { buildSystemPrompt, sessionNote } from "../agent/prompts.js";
import { runAgentTurn } from "../agent/run.js";
import type { Tool } from "../agent/tools/types.js";
import type { LLMProvider } from "../llm/provider.js";
import type { Retriever } from "../rag/retriever.js";

export const chatInputSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(2000),
      })
    )
    .min(1)
    .max(20)
    .refine((m) => m[m.length - 1].role === "user", {
      message: "El último mensaje debe ser del usuario",
    }),
  // SOLO para pruebas: en un sistema real sale de la sesión autenticada, nunca del body.
  customerId: z.number().int().positive().optional(),
});

export type ChatInput = z.infer<typeof chatInputSchema>;

export interface ChatDeps {
  provider: LLMProvider;
  retrieve: Retriever;
  tools: Tool[];
}

export async function chat(deps: ChatDeps, input: ChatInput) {
  const pregunta = input.messages[input.messages.length - 1].content;
  const hits = await deps.retrieve(pregunta);

  const result = await runAgentTurn({
    provider: deps.provider,
    tools: deps.tools,
    messages: input.messages,
    system: buildSystemPrompt(hits) + sessionNote(input.customerId),
    ctx: { customerId: input.customerId },
  });

  return {
    reply: result.text,
    sources: hits.map((h, i) => ({
      id: i + 1,
      documento: h.documento,
      similitud: Number(h.similitud.toFixed(3)),
    })),
    toolCalls: result.trace,
    usage: result.usage,
    finishReason: result.finishReason,
  };
}