import * as repo from "../repositories/ticket.repository.js";

const ESCALATION_WINDOW_MINUTES = 10;

export async function escalateToHuman(customerId: number, motivo: string) {
  const { id, nuevo } = await repo.createEscalationIfNone(customerId, motivo, ESCALATION_WINDOW_MINUTES);
  return { ticketId: id, nuevo };
}

export async function createSupportTicket(customerId: number, asunto: string, detalle: string) {
  return { ticketId: await repo.createTicket(customerId, asunto, detalle) };
}