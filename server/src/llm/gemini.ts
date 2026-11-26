import { GoogleGenAI } from "@google/genai";
import type { ChatOptions, LLMProvider, LLMResponse, Message } from "./provider.js";

export class GeminiProvider implements LLMProvider {
  private ai: GoogleGenAI;

  constructor(apiKey: string, private model: string) {
    this.ai = new GoogleGenAI({ 
      apiKey,
      httpOptions: { timeout: 30_000 }, 
    });
  }

  async chat(messages: Message[], options: ChatOptions = {}): Promise<LLMResponse> {
    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      config: {
        systemInstruction: options.system,
        temperature: options.temperature,
        maxOutputTokens: options.maxTokens,
      },
    });

    const u = response.usageMetadata;
    return {
      text: response.text ?? "",
      usage: {
        inputTokens: u?.promptTokenCount ?? 0,
        outputTokens: u?.candidatesTokenCount ?? 0,
        totalTokens: u?.totalTokenCount ?? 0,
      },
      finishReason: response.candidates?.[0]?.finishReason
        ? String(response.candidates[0].finishReason)
        : undefined,
    };
  }
}