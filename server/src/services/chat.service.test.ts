import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { chat, chatInputSchema, type ChatDeps } from "./chat.service.js";
import { FakeLLMProvider } from "../llm/fake.js";
import { SYSTEM_PROMPT } from "../agent/prompts.js";
import { createEscalationTool } from "../agent/tools/escalation.js";
import { createKnowledgeTool } from "../agent/tools/knowledge.js";
import type { Tool } from "../agent/tools/types.js";

function deps(over: Partial<ChatDeps> = {}): ChatDeps {
  return { provider: new FakeLLMProvider(), tools: [], ...over };
}

test("devuelve la respuesta del modelo", async () => {
  const out = await chat(deps({ provider: new FakeLLMProvider("Hola, ¿en qué te ayudo?") }), {
    messages: [{ role: "user", content: "Hola" }],
  });
  assert.equal(out.reply, "Hola, ¿en qué te ayudo?");
  assert.equal(out.escalated, false);
});

test("envía el system prompt del agente", async () => {
  const fake = new FakeLLMProvider();
  await chat(deps({ provider: fake }), { messages: [{ role: "user", content: "Hola" }] });
  assert.ok(fake.calls[0].options?.system?.startsWith(SYSTEM_PROMPT));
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

test("las herramientas reciben el customerId de la sesión", async () => {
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
  assert.deepEqual(out.toolCalls.map((t) => [t.name, t.ok]), [["consultar_pedido", true]]);
});

test("devuelve en sources los documentos que usó la herramienta de conocimiento", async () => {
  const knowledge = createKnowledgeTool(async () => [
    { documento: "devoluciones", chunkIndex: 0, contenido: "30 días.", similitud: 0.8123 },
  ]);
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "buscar_en_base_conocimiento", args: { pregunta: "plazo de devolución" } }] },
    "Tienes 30 días [devoluciones]",
  ]);
  const out = await chat(deps({ provider: fake, tools: [knowledge] }), {
    messages: [{ role: "user", content: "¿Cuánto tiempo tengo para devolver?" }],
  });
  assert.deepEqual(out.sources, [{ documento: "devoluciones", similitud: 0.812 }]);
});

test("marca la conversación como escalada cuando el agente deriva a un humano", async () => {
  const escalar = createEscalationTool(async () => ({ ticketId: 5, nuevo: true }));
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "escalar_a_humano", args: { motivo: "cliente muy molesto" } }] },
    "Te derivé con una persona",
  ]);
  const out = await chat(deps({ provider: fake, tools: [escalar] }), {
    messages: [{ role: "user", content: "¡Esto es una porquería, quiero hablar con alguien!" }],
    customerId: 1,
  });
  assert.equal(out.escalated, true);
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