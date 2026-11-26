import { Router } from "express";
import { z } from "zod";
import { getOrderForCustomer } from "../services/order.service.js";

export const ordersRouter = Router();

const paramsSchema = z.object({ id: z.coerce.number().int().positive() });
const querySchema = z.object({ customerId: z.coerce.number().int().positive() });

ordersRouter.get("/:id", async (req, res, next) => {
  try {
    const { id } = paramsSchema.parse(req.params);
    const { customerId } = querySchema.parse(req.query);
    const order = await getOrderForCustomer(id, customerId);
    if (!order) return res.status(404).json({ error: "Pedido no encontrado" });
    res.json(order);
  } catch (err) {
    next(err);
  }
});