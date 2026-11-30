import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  type Content,
  type GenerateContentConfig,
  type Part,
} from "@google/genai";
import type { ChatOptions, LLMProvider, LLMResponse, Message, ToolCall } from "./provider.js";

function toContent(m: Message): Content {
  switch (m.role) {
    case "user":
      return { role: "user", parts: [{ text: m.content }] };
    case "assistant": {
      // Si el turno vino del propio modelo, se reenvía tal cual (incluye metadatos internos)
      if (m.raw) return m.raw as Content;
      const parts: Part[] = [];
      if (m.content) parts.push({ text: m.content });
      for (const c of m.toolCalls ?? []) {
        parts.push({ functionCall: { id: c.id, name: c.name, args: c.args } });
      }
      return { role: "model", parts };
    }
    case "tool":
      return {
        role: "user",
        parts: m.results.map((r) => ({
          functionResponse: {
            id: r.id,
            name: r.name,
            response: r.isError ? { error: r.result } : { output: r.result },
          },
        })),
      };
  }
}

export class GeminiProvider implements LLMProvider {
  private ai: GoogleGenAI;

  constructor(apiKey: string, private model: string) {
    this.ai = new GoogleGenAI({ apiKey, httpOptions: { timeout: 90_000 } });
  }

  async chat(messages: Message[], options: ChatOptions = {}): Promise<LLMResponse> {
    const config: GenerateContentConfig = {
      systemInstruction: options.system,
      temperature: options.temperature,
      maxOutputTokens: options.maxTokens,
    };

    if (options.tools?.length) {
      config.tools = [
        {
          functionDeclarations: options.tools.map((t) => ({
            name: t.name,
            description: t.description,
            parametersJsonSchema: t.parameters,
          })),
        },
      ];
      config.toolConfig = {
        functionCallingConfig: {
          mode:
            options.toolMode === "none"
              ? FunctionCallingConfigMode.NONE
              : FunctionCallingConfigMode.AUTO,
        },
      };
    }

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: messages.map(toContent),
      config,
    });

    const candidate = response.candidates?.[0];
    const parts = candidate?.content?.parts ?? [];

    const text = parts
      .filter((p) => typeof p.text === "string" && !p.thought)
      .map((p) => p.text)
      .join("");

    const toolCalls: ToolCall[] = parts.flatMap((p) =>
      p.functionCall
        ? [{ id: p.functionCall.id, name: p.functionCall.name ?? "", args: p.functionCall.args ?? {} }]
        : []
    );

    const u = response.usageMetadata;
    return {
      text,
      toolCalls: toolCalls.length ? toolCalls : undefined,
      raw: toolCalls.length ? candidate?.content : undefined,
      usage: {
        inputTokens: u?.promptTokenCount ?? 0,
        outputTokens: u?.candidatesTokenCount ?? 0,
        totalTokens: u?.totalTokenCount ?? 0,
      },
      finishReason: candidate?.finishReason ? String(candidate.finishReason) : undefined,
    };
  }
}