import { Router } from "express";
import { z } from "zod";
import { listProducts } from "../services/product.service.js";

export const productsRouter = Router();

const querySchema = z.object({ q: z.string().max(100).optional() });

productsRouter.get("/", async (req, res, next) => {
  try {
    const { q } = querySchema.parse(req.query);
    res.json(await listProducts(q));
  } catch (err) {
    next(err);
  }
});