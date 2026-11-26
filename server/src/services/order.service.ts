import * as repo from "../repositories/order.repository.js";

export async function getOrderForCustomer(orderId: number, customerId: number) {
  const order = await repo.findByIdForCustomer(orderId, customerId);
  if (!order) return null;
  return { ...order, total: Number(order.total) };
}