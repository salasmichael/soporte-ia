import { z } from "zod";
import type { LLMProvider } from "../llm/provider.js";

import { buildSystemPrompt } from "../agent/prompts.js";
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
});

export type ChatInput = z.infer<typeof chatInputSchema>;

export async function chat(provider: LLMProvider, retrieve: Retriever, input: ChatInput) {
  const pregunta = input.messages[input.messages.length - 1].content;
  const hits = await retrieve(pregunta);

  const result = await provider.chat(input.messages, {
    system: buildSystemPrompt(hits),
    temperature: 0.3,
    maxTokens: 1000,
  });

  return {
    reply: result.text,
    sources: hits.map((h, i) => ({
      id: i + 1,
      documento: h.documento,
      similitud: Number(h.similitud.toFixed(3)),
    })),
    usage: result.usage,
    finishReason: result.finishReason,
  };
}