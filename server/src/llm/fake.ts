import type { ChatOptions, LLMProvider, LLMResponse, Message, ToolCall } from "./provider.js";

export type FakeStep = string | { text?: string; toolCalls: ToolCall[] };

export class FakeLLMProvider implements LLMProvider {
  calls: { messages: Message[]; options?: ChatOptions }[] = [];
  private index = 0;

  // Un string = siempre esa respuesta. Un arreglo = una respuesta por llamada (la última se repite).
  constructor(private script: FakeStep | FakeStep[] = "respuesta de prueba") {}

  async chat(messages: Message[], options?: ChatOptions): Promise<LLMResponse> {
    this.calls.push({ messages: [...messages], options });
    const steps = Array.isArray(this.script) ? this.script : [this.script];
    const step = steps[Math.min(this.index++, steps.length - 1)];
    const usage = { inputTokens: 10, outputTokens: 5, totalTokens: 15 };
    if (typeof step === "string") return { text: step, usage };
    // Igual que un modelo real: con toolMode "none" no puede pedir herramientas.
    if (options?.toolMode === "none") return { text: step.text || "respuesta sin herramientas", usage };
    return { text: step.text ?? "", toolCalls: step.toolCalls, usage };
  }
}