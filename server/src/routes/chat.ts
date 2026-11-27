import { Router } from "express";
import type { LLMProvider } from "../llm/provider.js";
import { chat, chatInputSchema } from "../services/chat.service.js";
import type { Retriever } from "../rag/retriever.js";


export function createChatRouter(provider: LLMProvider, retriever: Retriever) {
  const router = Router();

  router.post("/", async (req, res, next) => {
    const parsed = chatInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.issues });
      return;
    }
    try {
      res.json(await chat(provider, retriever, parsed.data));
    } catch (err) {
      console.error("Error llamando al LLM:", err);
      res.status(502).json({ error: "El servicio de IA no está disponible, intenta de nuevo" });
    }
  });

  return router;
}