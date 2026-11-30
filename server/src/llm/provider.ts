export interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>; // JSON Schema de los argumentos
}

export interface ToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResult {
  id?: string;
  name: string;
  result: unknown;
  isError: boolean;
}

export type Message =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[]; raw?: unknown }
  | { role: "tool"; results: ToolResult[] };

export interface ChatOptions {
  system?: string;
  temperature?: number;
  maxTokens?: number;
  tools?: ToolDef[];
  toolMode?: "auto" | "none";
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface LLMResponse {
  text: string;
  usage: Usage;
  finishReason?: string;
  toolCalls?: ToolCall[];
  raw?: unknown;
}

export interface LLMProvider {
  chat(messages: Message[], options?: ChatOptions): Promise<LLMResponse>;
}