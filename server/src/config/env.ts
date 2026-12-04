import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  LLM_PROVIDER: z.string().default("gemini"),
  LLM_MODEL: z.string().optional(),
  EMBEDDING_PROVIDER: z.string().default("gemini"),
  GEMINI_API_KEY: z.string().optional(),
  EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(768),
  RAG_TOP_K: z.coerce.number().int().min(1).max(10).default(4),
  RAG_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.55),
  MAX_HISTORY_MESSAGES: z.coerce.number().int().min(2).max(100).default(20),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  ACTION_TTL_MINUTES: z.coerce.number().int().positive().default(15),
});

export const env = schema.parse(process.env);