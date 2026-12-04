import { createSupportTicket, escalateToHuman } from "../../services/ticket.service.js";
import type { Retriever } from "../../rag/retriever.js";
import { createEscalationTool } from "./escalation.js";
import { createKnowledgeTool } from "./knowledge.js";
import { consultarPedido } from "./orders.js";
import { buscarProductos } from "./products.js";
import { createTicketTool } from "./ticket.js";
import type { Tool } from "./types.js";

export function createTools(deps: { retrieve: Retriever }): Tool[] {
  return [
    buscarProductos,
    consultarPedido,
    createKnowledgeTool(deps.retrieve),
    createEscalationTool(escalateToHuman),
    createTicketTool(createSupportTicket),
  ];
}