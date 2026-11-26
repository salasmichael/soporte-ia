import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  LLM_PROVIDER: z.string().default("gemini"),
  LLM_MODEL: z.string().optional(),
  EMBEDDING_PROVIDER: z.string().default("gemini"),
  GEMINI_API_KEY: z.string().optional(),
});

export const env = schema.parse(process.env);