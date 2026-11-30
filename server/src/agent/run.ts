import type { ChatOptions, LLMProvider, Message, Usage } from "../llm/provider.js";
import { toToolDefs } from "./tools/definitions.js";
import { executeToolCall, failedExecution, type ToolTrace } from "./tools/executor.js";
import type { Tool, ToolContext } from "./tools/types.js";

export const MAX_TOOL_CALLS_PER_TURN = 3;
const FALLBACK_REPLY = "No pude generar una respuesta. ¿Puedes reformular tu consulta?";

export interface AgentTurnInput {
  provider: LLMProvider;
  tools: Tool[];
  messages: Message[];
  system: string;
  ctx: ToolContext;
}

export interface AgentTurnResult {
  text: string;
  usage: Usage;
  finishReason?: string;
  trace: ToolTrace[];
}

function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    totalTokens: a.totalTokens + b.totalTokens,
  };
}

// Una sola ronda: el modelo puede pedir herramientas una vez. El módulo 6 lo convierte en un loop.
export async function runAgentTurn(input: AgentTurnInput): Promise<AgentTurnResult> {
  const { provider, tools, messages, system, ctx } = input;
  const options: ChatOptions = { system, temperature: 0.3, maxTokens: 1000 };
  const defs = toToolDefs(tools);

  const first = await provider.chat(messages, { ...options, tools: defs });
  if (!first.toolCalls?.length) {
    return { text: first.text, usage: first.usage, finishReason: first.finishReason, trace: [] };
  }

  // Cada llamada del modelo debe recibir una respuesta, aunque sea de rechazo.
  const executions = await Promise.all(
    first.toolCalls.map((call, i) =>
      i < MAX_TOOL_CALLS_PER_TURN
        ? executeToolCall(tools, call, ctx)
        : Promise.resolve(failedExecution(call, "Demasiadas llamadas a herramientas en un mismo turno"))
    )
  );

  const history: Message[] = [
    ...messages,
    { role: "assistant", content: first.text, toolCalls: first.toolCalls, raw: first.raw },
    { role: "tool", results: executions.map((e) => e.result) },
  ];

  // Segunda llamada con toolMode "none": el modelo ya tiene los datos y debe redactar la respuesta.
  const second = await provider.chat(history, { ...options, tools: defs, toolMode: "none" });

  return {
    text: second.text.trim() || FALLBACK_REPLY,
    usage: addUsage(first.usage, second.usage),
    finishReason: second.finishReason,
    trace: executions.map((e) => e.trace),
  };
}