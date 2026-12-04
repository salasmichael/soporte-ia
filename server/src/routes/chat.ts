import { Router } from "express";
import { chat, chatInputSchema, ConversationNotFoundError, type ChatDeps } from "../services/chat.service.js";

export function createChatRouter(deps: ChatDeps) {
  const router = Router();

  router.post("/", async (req, res) => {
    const parsed = chatInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.issues });
      return;
    }
    try {
      res.json(await chat(deps, parsed.data));
    } catch (err) {
      if (err instanceof ConversationNotFoundError) {
        res.status(404).json({ error: "Conversación no encontrada" });
        return;
      }
      console.error("Error en /chat:", err);
      res.status(502).json({ error: "El servicio no está disponible, intenta de nuevo" });
    }
  });

  return router;
}