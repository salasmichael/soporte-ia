import { env } from "../config/env.js";
import { GeminiProvider } from "./gemini.js";
import type { LLMProvider } from "./provider.js";

export function createLLMProvider(): LLMProvider {
  switch (env.LLM_PROVIDER) {
    case "gemini": {
      if (!env.GEMINI_API_KEY || !env.LLM_MODEL) {
        throw new Error("Con LLM_PROVIDER=gemini defina GEMINI_API_KEY y LLM_MODEL en .env");
      }
      return new GeminiProvider(env.GEMINI_API_KEY, env.LLM_MODEL);
    }
    default:
      throw new Error(`Proveedor LLM no soportado: ${env.LLM_PROVIDER}`);
  }
}