import { z } from "zod";
import { SYSTEM_PROMPT, sessionNote } from "../agent/prompts.js";
import { runAgentTurn } from "../agent/run.js";
import type { Tool, ToolSource } from "../agent/tools/types.js";
import type { LLMProvider } from "../llm/provider.js";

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
  tools: Tool[];
}

export async function chat(deps: ChatDeps, input: ChatInput) {
  const sources: ToolSource[] = [];

  const result = await runAgentTurn({
    provider: deps.provider,
    tools: deps.tools,
    messages: input.messages,
    system: SYSTEM_PROMPT + sessionNote(input.customerId),
    ctx: { customerId: input.customerId, sources },
  });

  return {
    reply: result.text,
    escalated: result.escalated,
    stoppedBy: result.stoppedBy,
    sources,
    toolCalls: result.trace,
    usage: result.usage,
    finishReason: result.finishReason,
  };
}