import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { chat, chatInputSchema, type ChatDeps } from "./chat.service.js";
import { FakeLLMProvider } from "../llm/fake.js";
import type { Retriever } from "../rag/retriever.js";
import type { Tool } from "../agent/tools/types.js";

const sinContexto: Retriever = async () => [];
const conContexto: Retriever = async () => [
  { documento: "devoluciones", chunkIndex: 0, contenido: "Puedes devolver en 30 días.", similitud: 0.8123 },
];

function deps(over: Partial<ChatDeps> = {}): ChatDeps {
  return { provider: new FakeLLMProvider(), retrieve: sinContexto, tools: [], ...over };
}

test("devuelve la respuesta del modelo", async () => {
  const out = await chat(deps({ provider: new FakeLLMProvider("Hola, ¿en qué te ayudo?") }), {
    messages: [{ role: "user", content: "Hola" }],
  });
  assert.equal(out.reply, "Hola, ¿en qué te ayudo?");
});

test("sin fragmentos relevantes, el prompt lo indica y sources queda vacío", async () => {
  const fake = new FakeLLMProvider();
  const out = await chat(deps({ provider: fake }), { messages: [{ role: "user", content: "Hola" }] });
  assert.ok(fake.calls[0].options?.system?.includes("No se encontró información relevante"));
  assert.deepEqual(out.sources, []);
});

test("con fragmentos, los inyecta en el system prompt y devuelve sources", async () => {
  const fake = new FakeLLMProvider();
  const out = await chat(deps({ provider: fake, retrieve: conContexto }), {
    messages: [{ role: "user", content: "¿Puedo devolver algo?" }],
  });
  assert.ok(fake.calls[0].options?.system?.includes("Puedes devolver en 30 días."));
  assert.deepEqual(out.sources, [{ id: 1, documento: "devoluciones", similitud: 0.812 }]);
});

test("busca usando solo el último mensaje del usuario", async () => {
  let consulta = "";
  const espia: Retriever = async (q) => {
    consulta = q;
    return [];
  };
  await chat(deps({ retrieve: espia }), {
    messages: [
      { role: "user", content: "Hola" },
      { role: "assistant", content: "Hola, ¿en qué te ayudo?" },
      { role: "user", content: "¿Cuánto tarda el envío?" },
    ],
  });
  assert.equal(consulta, "¿Cuánto tarda el envío?");
});

test("el modelo sabe si hay sesión, pero nunca recibe el id del cliente", async () => {
  const fake = new FakeLLMProvider();
  await chat(deps({ provider: fake }), {
    messages: [{ role: "user", content: "Hola" }],
    customerId: 424242,
  });
  const system = fake.calls[0].options?.system ?? "";
  assert.ok(system.includes("está identificado"));
  assert.ok(!system.includes("424242"));

  const fake2 = new FakeLLMProvider();
  await chat(deps({ provider: fake2 }), { messages: [{ role: "user", content: "Hola" }] });
  assert.ok(fake2.calls[0].options?.system?.includes("NO está identificado"));
});

test("las herramientas reciben el customerId de la sesión y se reporta el uso en toolCalls", async () => {
  const schema = z.object({ orderId: z.number() });
  let visto: number | undefined;
  const tool: Tool<typeof schema> = {
    name: "consultar_pedido",
    description: "d",
    schema,
    async execute(_a, ctx) {
      visto = ctx.customerId;
      return { encontrado: true };
    },
  };
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "consultar_pedido", args: { orderId: 1 } }] },
    "Tu pedido está enviado",
  ]);
  const out = await chat(deps({ provider: fake, tools: [tool] }), {
    messages: [{ role: "user", content: "¿Y mi pedido 1?" }],
    customerId: 2,
  });
  assert.equal(visto, 2);
  assert.equal(out.reply, "Tu pedido está enviado");
  assert.deepEqual(out.toolCalls.map((t) => [t.name, t.ok]), [["consultar_pedido", true]]);
});

test("rechaza un historial cuyo último mensaje no es del usuario", () => {
  const r = chatInputSchema.safeParse({ messages: [{ role: "assistant", content: "Hola" }] });
  assert.equal(r.success, false);
});

test("rechaza mensajes vacíos y customerId inválido", () => {
  assert.equal(chatInputSchema.safeParse({ messages: [{ role: "user", content: "" }] }).success, false);
  assert.equal(
    chatInputSchema.safeParse({ messages: [{ role: "user", content: "hola" }], customerId: -1 }).success,
    false
  );
});