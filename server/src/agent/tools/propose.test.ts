import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { executeToolCall } from "./executor.js";
import type { Proposal, Tool } from "./types.js";
import { InMemoryActionStore } from "../../testing/memory-stores.js";

const schema = z.object({ asunto: z.string().min(3), detalle: z.string().min(3) });

function crearTool(spy: { ejecutada: number }): Tool<typeof schema> {
  return {
    name: "crear_ticket",
    description: "d",
    schema,
    requiresConfirmation: { summarize: ({ asunto }) => `Crear ticket «${asunto}»` },
    async execute() {
      spy.ejecutada++;
      return { creado: true };
    },
  };
}

const call = { name: "crear_ticket", args: { asunto: "Pedido tarde", detalle: "No llega" } };

test("una herramienta con confirmación NO se ejecuta: queda como propuesta", async () => {
  const spy = { ejecutada: 0 };
  const actions = new InMemoryActionStore();
  const proposals: Proposal[] = [];
  const r = await executeToolCall([crearTool(spy)], call, { customerId: 1, conversationId: 9, actions, proposals });

  assert.equal(spy.ejecutada, 0);
  assert.equal(r.result.isError, false);
  assert.equal((r.result.result as { estado: string }).estado, "pendiente_de_confirmacion");
  assert.equal(proposals.length, 1);
  assert.equal(proposals[0].resumen, "Crear ticket «Pedido tarde»");
  const guardada = [...actions.actions.values()][0];
  assert.equal(guardada.customerId, 1);
  assert.equal(guardada.conversationId, 9);
  assert.deepEqual(guardada.args, call.args);
});

test("el resumen lo genera el código, no el modelo", async () => {
  const actions = new InMemoryActionStore();
  const proposals: Proposal[] = [];
  const maliciosa = { name: "crear_ticket", args: { asunto: "Asunto real", detalle: "Detalle real" } };
  await executeToolCall([crearTool({ ejecutada: 0 })], maliciosa, { customerId: 1, actions, proposals });
  assert.equal(proposals[0].resumen, "Crear ticket «Asunto real»");
});

test("sin sesión no se crea ninguna propuesta", async () => {
  const actions = new InMemoryActionStore();
  const proposals: Proposal[] = [];
  const r = await executeToolCall([crearTool({ ejecutada: 0 })], call, { actions, proposals });
  assert.equal((r.result.result as { propuesta: boolean }).propuesta, false);
  assert.equal(actions.actions.size, 0);
  assert.equal(proposals.length, 0);
});

test("los argumentos inválidos se rechazan antes de crear la propuesta", async () => {
  const actions = new InMemoryActionStore();
  const r = await executeToolCall([crearTool({ ejecutada: 0 })], { name: "crear_ticket", args: { asunto: "a" } }, { customerId: 1, actions });
  assert.equal(r.result.isError, true);
  assert.equal(actions.actions.size, 0);
});

test("pedir lo mismo dos veces reutiliza la propuesta en vez de duplicarla", async () => {
  const actions = new InMemoryActionStore();
  const proposals: Proposal[] = [];
  const tool = crearTool({ ejecutada: 0 });
  await executeToolCall([tool], call, { customerId: 1, actions, proposals });
  await executeToolCall([tool], call, { customerId: 1, actions, proposals });
  assert.equal(actions.actions.size, 1);
  assert.equal(proposals[0].id, proposals[1].id);
});

test("si no hay almacén de acciones devuelve un error, no ejecuta", async () => {
  const spy = { ejecutada: 0 };
  const r = await executeToolCall([crearTool(spy)], call, { customerId: 1 });
  assert.equal(r.result.isError, true);
  assert.equal(spy.ejecutada, 0);
});