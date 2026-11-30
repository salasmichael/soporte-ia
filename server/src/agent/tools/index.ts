import { consultarPedido } from "./orders.js";
import { buscarProductos } from "./products.js";
import type { Tool } from "./types.js";

export const tools: Tool[] = [buscarProductos, consultarPedido];