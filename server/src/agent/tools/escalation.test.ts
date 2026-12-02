import { test } from "node:test";
import assert from "node:assert/strict";
import { createEscalationTool } from "./escalation.js";

test("sin sesión no escala y pide iniciar sesión", async () => {
  let llamada = false;
  const tool = createEscalationTool(async () => {
    llamada = true;
    return { ticketId: 1, nuevo: true };
  });
  const out = (await tool.execute({ motivo: "cliente molesto" }, {})) as { escalado: boolean; mensaje: string };
  assert.equal(out.escalado, false);
  assert.match(out.mensaje, /inicie sesión/);
  assert.equal(llamada, false);
});

test("con sesión escala usando el customerId del contexto", async () => {
  let recibido: [number, string] | undefined;
  const tool = createEscalationTool(async (customerId, motivo) => {
    recibido = [customerId, motivo];
    return { ticketId: 7, nuevo: true };
  });
  const out = await tool.execute({ motivo: "cliente molesto" }, { customerId: 3 });
  assert.deepEqual(recibido, [3, "cliente molesto"]);
  assert.deepEqual(out, { escalado: true, ticketId: 7, mensaje: "Caso derivado a un agente humano." });
});

test("si ya había una escalación reciente lo indica", async () => {
  const tool = createEscalationTool(async () => ({ ticketId: 7, nuevo: false }));
  const out = (await tool.execute({ motivo: "otra vez" }, { customerId: 3 })) as { mensaje: string };
  assert.match(out.mensaje, /ya había sido derivado/);
});

test("rechaza motivos vacíos o demasiado largos", () => {
  const tool = createEscalationTool(async () => ({ ticketId: 1, nuevo: true }));
  assert.equal(tool.schema.safeParse({ motivo: "  " }).success, false);
  assert.equal(tool.schema.safeParse({ motivo: "x".repeat(301) }).success, false);
});