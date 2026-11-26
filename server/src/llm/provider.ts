export type Role = "user" | "assistant";

export interface Message {
  role: Role;
  content: string;
}

export interface ChatOptions {
  system?: string;
  temperature?: number;
  maxTokens?: number;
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
}

export interface LLMProvider {
  chat(messages: Message[], options?: ChatOptions): Promise<LLMResponse>;
 
}