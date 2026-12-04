import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { productsRouter } from "./routes/products.js";
import { ordersRouter } from "./routes/orders.js";
import { createChatRouter } from "./routes/chat.js";
import { createLLMProvider } from "./llm/index.js";
import { createKnowledgeRouter } from "./routes/knowledge.js";
import { createEmbeddingProvider } from "./rag/index.js";
import { createRetriever } from "./rag/retriever.js";
import { createTools } from "./agent/tools/index.js";
import { RateLimiter, rateLimit } from "./middleware/rate-limit.js";
import { createActionStore } from "./repositories/action.repository.js";
import { conversationStore } from "./repositories/conversation.repository.js";
import { createActionsRouter } from "./routes/actions.js";



const embeddings = createEmbeddingProvider();
const retriever = createRetriever(embeddings, {
  k: env.RAG_TOP_K,
  minSimilarity: env.RAG_MIN_SIMILARITY,
});


const app = express();
app.use(cors({ exposedHeaders: ["Retry-After"] }));
app.use(express.json());

app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

app.get("/health", (_req, res) => res.json({ ok: true }));
app.use("/products", productsRouter);
app.use("/orders", ordersRouter);

// Manejo de errores centralizado
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: "Datos inválidos", detalles: err.issues });
  }
  console.error(err);
  res.status(500).json({ error: "Error interno" });
});

app.use("/knowledge", createKnowledgeRouter(embeddings));

const tools = createTools({ retrieve: retriever });
const actionStore = createActionStore(env.ACTION_TTL_MINUTES);
const chatLimiter = new RateLimiter(env.RATE_LIMIT_MAX, env.RATE_LIMIT_WINDOW_SECONDS * 1000);

app.use(
  "/chat",
  rateLimit(chatLimiter),
  createChatRouter({
    provider: createLLMProvider(),
    tools,
    conversations: conversationStore,
    actions: actionStore,
    maxHistory: env.MAX_HISTORY_MESSAGES,
  })
);
app.use("/actions", createActionsRouter({ store: actionStore, tools, conversations: conversationStore }));


app.listen(env.PORT, () => {
  console.log(`API escuchando en http://localhost:${env.PORT}`);
});