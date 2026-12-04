import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { cancelAction, confirmAction, type ActionDeps } from "./action.service.js";
import { InMemoryActionStore, InMemoryConversationStore } from "../testing/memory-stores.js";
import type { Tool, ToolContext } from "../agent/tools/types.js";

const schema = z.object({ asunto: z.string().min(3) });

function setup(over: { fallar?: boolean; now?: () => number } = {}) {
  const ejecuciones: { args: unknown; ctx: ToolContext }[] = [];
  const tool: Tool<typeof schema> = {
    name: "crear_ticket",
    description: "d",
    schema,
    requiresConfirmation: { summarize: ({ asunto }) => `Crear «${asunto}»` },
    async execute(args, ctx) {
      if (over.fallar) throw new Error("fallo interno");
      ejecuciones.push({ args, ctx });
      return { creado: true, ticketId: 7 };
    },
  };
  const store = new InMemoryActionStore(15, over.now);
  const conversations = new InMemoryConversationStore();
  const deps: ActionDeps = { store, tools: [tool], conversations };
  return { deps, store, conversations, ejecuciones };
}

async function proponer(store: InMemoryActionStore, conversationId?: number, args: Record<string, unknown> = { asunto: "Pedido tarde" }) {
  return store.create({ customerId: 1, conversationId, tool: "crear_ticket", args, resumen: "Crear «Pedido tarde»" });
}

test("confirmar ejecuta la acción con el cliente de la confirmación", async () => {
  const { deps, store, ejecuciones } = setup();
  const a = await proponer(store);
  const out = await confirmAction(deps, a.id, 1);
  assert.deepEqual(out, { status: "done", result: { creado: true, ticketId: 7 } });
  assert.equal(ejecuciones.length, 1);
  assert.equal(ejecuciones[0].ctx.customerId, 1);
});

test("otro cliente no puede confirmar la acción", async () => {
  const { deps, store, ejecuciones } = setup();
  const a = await proponer(store);
  assert.deepEqual(await confirmAction(deps, a.id, 2), { status: "unavailable" });
  assert.equal(ejecuciones.length, 0);
});

test("no se puede confirmar dos veces", async () => {
  const { deps, store, ejecuciones } = setup();
  const a = await proponer(store);
  await confirmAction(deps, a.id, 1);
  assert.deepEqual(await confirmAction(deps, a.id, 1), { status: "unavailable" });
  assert.equal(ejecuciones.length, 1);
});

test("dos confirmaciones simultáneas ejecutan una sola vez", async () => {
  const { deps, store, ejecuciones } = setup();
  const a = await proponer(store);
  const [x, y] = await Promise.all([confirmAction(deps, a.id, 1), confirmAction(deps, a.id, 1)]);
  assert.deepEqual([x.status, y.status].sort(), ["done", "unavailable"]);
  assert.equal(ejecuciones.length, 1);
});

test("una acción expirada no se puede confirmar", async () => {
  const clock = { t: 1_000_000 };
  const { deps, store, ejecuciones } = setup({ now: () => clock.t });
  const a = await proponer(store);
  clock.t += 16 * 60_000;
  assert.deepEqual(await confirmAction(deps, a.id, 1), { status: "unavailable" });
  assert.equal(ejecuciones.length, 0);
});

test("una acción cancelada no se puede confirmar", async () => {
  const { deps, store } = setup();
  const a = await proponer(store);
  assert.equal(await cancelAction(deps, a.id, 1), true);
  assert.deepEqual(await confirmAction(deps, a.id, 1), { status: "unavailable" });
});

test("solo el dueño puede cancelar", async () => {
  const { deps, store } = setup();
  const a = await proponer(store);
  assert.equal(await cancelAction(deps, a.id, 2), false);
  assert.equal(await cancelAction(deps, a.id, 1), true);
});

test("si la herramienta falla, la acción queda fallida y no se filtra el error", async () => {
  const { deps, store } = setup({ fallar: true });
  const a = await proponer(store);
  const original = console.error;
  console.error = () => {};
  const out = await confirmAction(deps, a.id, 1);
  console.error = original;
  assert.deepEqual(out, { status: "failed" });
  assert.equal(store.actions.get(a.id)?.estado, "fallida");
});

test("los argumentos guardados se validan de nuevo antes de ejecutar", async () => {
  const { deps, store, ejecuciones } = setup();
  const a = await proponer(store, undefined, { asunto: "x" }); // inválido para el esquema (mínimo 3)
  assert.deepEqual(await confirmAction(deps, a.id, 1), { status: "failed" });
  assert.equal(ejecuciones.length, 0);
});

test("deja constancia de la confirmación en la conversación", async () => {
  const { deps, store, conversations } = setup();
  const conv = await conversations.create(1);
  const a = await proponer(store, conv.id);
  await confirmAction(deps, a.id, 1);
  const msgs = await conversations.recentMessages(conv.id, 10);
  assert.equal(msgs.length, 1);
  assert.match(msgs[0].content, /Acción confirmada por el cliente y ejecutada: Crear «Pedido tarde»/);
});

test("si no se puede escribir la constancia, la confirmación igual se completa", async () => {
  const { deps, store, conversations } = setup();
  conversations.appendAssistantNote = async () => {
    throw new Error("falla");
  };
  const conv = await conversations.create(1);
  const a = await proponer(store, conv.id);
  const original = console.error;
  console.error = () => {};
  const out = await confirmAction(deps, a.id, 1);
  console.error = original;
  assert.equal(out.status, "done");
});