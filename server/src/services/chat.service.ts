import { z } from "zod";
import { SYSTEM_PROMPT } from "../agent/prompts.js";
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
});

export type ChatInput = z.infer<typeof chatInputSchema>;

export async function chat(provider: LLMProvider, input: ChatInput) {
  const result = await provider.chat(input.messages, {
    system: SYSTEM_PROMPT,
    temperature: 0.3,
    maxTokens: 1000,
  });
  return { reply: result.text, usage: result.usage, finishReason: result.finishReason };
}