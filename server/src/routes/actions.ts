import { Router } from "express";
import { z } from "zod";
import { cancelAction, confirmAction, type ActionDeps } from "../services/action.service.js";

const paramsSchema = z.object({ id: z.uuid() });
// SOLO para pruebas: en un sistema real el cliente sale de la sesión autenticada.
const bodySchema = z.object({ customerId: z.number().int().positive() });

const NOT_AVAILABLE = { error: "La acción no existe, ya fue usada o expiró" };

export function createActionsRouter(deps: ActionDeps) {
  const router = Router();

  router.post("/:id/confirm", async (req, res, next) => {
    try {
      const { id } = paramsSchema.parse(req.params);
      const { customerId } = bodySchema.parse(req.body);
      const outcome = await confirmAction(deps, id, customerId);
      if (outcome.status === "unavailable") {
        res.status(404).json(NOT_AVAILABLE);
        return;
      }
      if (outcome.status === "failed") {
        res.status(500).json({ error: "No se pudo ejecutar la acción" });
        return;
      }
      res.json({ ok: true, resultado: outcome.result });
    } catch (err) {
      next(err);
    }
  });

  router.post("/:id/cancel", async (req, res, next) => {
    try {
      const { id } = paramsSchema.parse(req.params);
      const { customerId } = bodySchema.parse(req.body);
      if (!(await cancelAction(deps, id, customerId))) {
        res.status(404).json(NOT_AVAILABLE);
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}