import type { ChatOptions, LLMProvider, Message, Usage } from "../llm/provider.js";
import { toToolDefs } from "./tools/definitions.js";
import { ESCALATION_TOOL } from "./tools/escalation.js";
import {
  executeToolCall,
  failedExecution,
  type ToolExecution,
  type ToolTrace,
} from "./tools/executor.js";
import type { Tool, ToolContext } from "./tools/types.js";

export const MAX_ITERATIONS = 5; // llamadas al modelo con herramientas habilitadas
export const MAX_TOOL_CALLS_PER_STEP = 3; // herramientas ejecutadas por cada llamada al modelo
export const MAX_TOOL_FAILURES = 2; // errores de herramientas tolerados en un turno

const FALLBACK_REPLY = "No pude generar una respuesta. ¿Puedes reformular tu consulta?";

const NOTE_LIMIT =
  "\n\nAVISO: alcanzaste el límite de consultas de este turno. Responde con lo que ya sabes. " +
  "Si falta información, dilo con claridad y ofrece derivar al cliente con un agente humano. No inventes datos.";
const NOTE_FAILURES =
  "\n\nAVISO: las herramientas fallaron repetidamente. Discúlpate brevemente, no inventes datos " +
  "y ofrece derivar al cliente con un agente humano.";
const NOTE_ESCALATED =
  "\n\nAVISO: el caso ya fue derivado a un agente humano. Díselo al cliente con claridad: " +
  "que una persona lo contactará y que no necesita repetir su problema.";

export type StopReason = "limit" | "failures";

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
  escalated: boolean;
  stoppedBy?: StopReason;
}

function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    totalTokens: a.totalTokens + b.totalTokens,
  };
}

function didEscalate(e: ToolExecution): boolean {
  if (e.trace.name !== ESCALATION_TOOL || e.result.isError) return false;
  return (e.result.result as { escalado?: boolean } | null)?.escalado === true;
}

export async function runAgentTurn(input: AgentTurnInput): Promise<AgentTurnResult> {
  const { provider, tools, messages, system, ctx } = input;
  const options: ChatOptions = { system, temperature: 0.3, maxTokens: 1000 };
  const defs = toToolDefs(tools);

  const history: Message[] = [...messages];
  const trace: ToolTrace[] = [];
  let usage: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  let failures = 0;
  let escalated = false;
  let stoppedBy: StopReason | undefined;

  // El loop: el modelo decide en cada vuelta si responde o pide herramientas.
  for (let step = 0; step < MAX_ITERATIONS; step++) {
    const res = await provider.chat(history, { ...options, tools: defs });
    usage = addUsage(usage, res.usage);

    if (!res.toolCalls?.length) {
      return {
        text: res.text.trim() || FALLBACK_REPLY,
        usage,
        finishReason: res.finishReason,
        trace,
        escalated,
      };
    }

    // Cada llamada del modelo debe recibir una respuesta, aunque sea de rechazo.
    const executions = await Promise.all(
      res.toolCalls.map((call, i) =>
        i < MAX_TOOL_CALLS_PER_STEP
          ? executeToolCall(tools, call, ctx)
          : Promise.resolve(failedExecution(call, "Demasiadas llamadas a herramientas a la vez"))
      )
    );

    history.push(
      { role: "assistant", content: res.text, toolCalls: res.toolCalls, raw: res.raw },
      { role: "tool", results: executions.map((e) => e.result) }
    );

    for (const e of executions) {
      trace.push(e.trace);
      if (e.result.isError) failures++;
      if (didEscalate(e)) escalated = true;
    }

    if (failures >= MAX_TOOL_FAILURES) {
      stoppedBy = "failures";
      break;
    }
  }

  stoppedBy ??= "limit";

  // Regla de decisión en CÓDIGO (no depende de que el modelo se acuerde):
  // si las herramientas fallan repetidamente, se deriva a una persona.
  if (stoppedBy === "failures" && !escalated && tools.some((t) => t.name === ESCALATION_TOOL)) {
    const auto = await executeToolCall(
      tools,
      { name: ESCALATION_TOOL, args: { motivo: "Fallos repetidos de las herramientas durante la conversación" } },
      ctx
    );
    trace.push(auto.trace);
    escalated = didEscalate(auto);
  }

  // Se cortó el loop: una última llamada SIN herramientas para cerrar con una respuesta útil.
  const note = escalated ? NOTE_ESCALATED : stoppedBy === "failures" ? NOTE_FAILURES : NOTE_LIMIT;
  const final = await provider.chat(history, {
    ...options,
    system: system + note,
    tools: defs,
    toolMode: "none",
  });

  return {
    text: final.text.trim() || FALLBACK_REPLY,
    usage: addUsage(usage, final.usage),
    finishReason: final.finishReason,
    trace,
    escalated,
    stoppedBy,
  };
}