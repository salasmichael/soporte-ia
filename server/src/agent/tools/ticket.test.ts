import { test } from "node:test";
import assert from "node:assert/strict";
import { createTicketTool } from "./ticket.js";

test("declara que requiere confirmación y resume la acción", () => {
  const tool = createTicketTool(async () => ({ ticketId: 1 }));
  assert.ok(tool.requiresConfirmation);
  assert.equal(
    tool.requiresConfirmation.summarize({ asunto: "Pedido tarde", detalle: "No ha llegado en 10 días" }),
    "Crear ticket de soporte «Pedido tarde»: No ha llegado en 10 días"
  );
});

test("execute usa el customerId del contexto", async () => {
  let recibido: [number, string, string] | undefined;
  const tool = createTicketTool(async (c, a, d) => {
    recibido = [c, a, d];
    return { ticketId: 42 };
  });
  const out = await tool.execute({ asunto: "Pedido tarde", detalle: "No ha llegado en 10 días" }, { customerId: 3 });
  assert.deepEqual(recibido, [3, "Pedido tarde", "No ha llegado en 10 días"]);
  assert.deepEqual(out, { creado: true, ticketId: 42 });
});

test("execute falla si no hay cliente identificado", async () => {
  const tool = createTicketTool(async () => ({ ticketId: 1 }));
  await assert.rejects(() => tool.execute({ asunto: "Pedido tarde", detalle: "No ha llegado en 10 días" }, {}));
});

test("rechaza asuntos y detalles demasiado cortos o largos", () => {
  const tool = createTicketTool(async () => ({ ticketId: 1 }));
  assert.equal(tool.schema.safeParse({ asunto: "hey", detalle: "x".repeat(20) }).success, false);
  assert.equal(tool.schema.safeParse({ asunto: "Asunto válido", detalle: "corto" }).success, false);
  assert.equal(tool.schema.safeParse({ asunto: "Asunto válido", detalle: "x".repeat(1001) }).success, false);
});