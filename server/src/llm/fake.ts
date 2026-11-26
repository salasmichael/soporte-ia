import type { ChatOptions, LLMProvider, LLMResponse, Message } from "./provider.js";

export class FakeLLMProvider implements LLMProvider {
  calls: { messages: Message[]; options?: ChatOptions }[] = [];

  constructor(private reply = "respuesta de prueba") {}

  async chat(messages: Message[], options?: ChatOptions): Promise<LLMResponse> {
    this.calls.push({ messages, options });
    return {
      text: this.reply,
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    };
  }
}