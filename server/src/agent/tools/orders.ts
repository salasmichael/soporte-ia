import { z } from "zod";
import { getOrderForCustomer } from "../../services/order.service.js";
import type { Tool } from "./types.js";

// Fíjate: el esquema NO tiene customerId. El modelo no puede elegir de quién es el pedido.
const schema = z.object({
  orderId: z.number().int().positive().describe("Número del pedido, por ejemplo 1"),
});

export const consultarPedido: Tool<typeof schema> = {
  name: "consultar_pedido",
  description:
    "Consulta el estado, el total y los productos de un pedido del cliente actual. " +
    "Solo encuentra pedidos que pertenezcan al cliente de la conversación.",
  schema,
  async execute({ orderId }, ctx) {
    if (ctx.customerId === undefined) {
      return { encontrado: false, mensaje: "El cliente no ha iniciado sesión: no se pueden consultar pedidos." };
    }
    const order = await getOrderForCustomer(orderId, ctx.customerId);
    if (!order) {
      // Mismo mensaje si no existe o si es de otro cliente: no se filtra información.
      return { encontrado: false, mensaje: "No existe un pedido con ese número para este cliente." };
    }
    return {
      encontrado: true,
      pedido: {
        id: order.id,
        estado: order.estado,
        total: order.total,
        fecha: order.created_at.toISOString(),
        productos: order.items,
      },
    };
  },
};