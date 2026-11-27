import { test } from "node:test";
import assert from "node:assert/strict";
import { chat, chatInputSchema } from "./chat.service.js";
import { FakeLLMProvider } from "../llm/fake.js";
import type { Retriever } from "../rag/retriever.js";

const sinContexto: Retriever = async () => [];
const conContexto: Retriever = async () => [
  { documento: "devoluciones", chunkIndex: 0, contenido: "Puedes devolver en 30 días.", similitud: 0.8123 },
];

test("devuelve la respuesta del modelo", async () => {
  const fake = new FakeLLMProvider("Hola, ¿en qué te ayudo?");
  const out = await chat(fake, sinContexto, { messages: [{ role: "user", content: "Hola" }] });
  assert.equal(out.reply, "Hola, ¿en qué te ayudo?");
});

test("sin fragmentos relevantes, el prompt lo indica y sources queda vacío", async () => {
  const fake = new FakeLLMProvider();
  const out = await chat(fake, sinContexto, { messages: [{ role: "user", content: "Hola" }] });
  assert.ok(fake.calls[0].options?.system?.includes("No se encontró información relevante"));
  assert.deepEqual(out.sources, []);
});

test("con fragmentos, los inyecta en el system prompt y devuelve sources", async () => {
  const fake = new FakeLLMProvider();
  const out = await chat(fake, conContexto, {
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
  await chat(new FakeLLMProvider(), espia, {
    messages: [
      { role: "user", content: "Hola" },
      { role: "assistant", content: "Hola, ¿en qué te ayudo?" },
      { role: "user", content: "¿Cuánto tarda el envío?" },
    ],
  });
  assert.equal(consulta, "¿Cuánto tarda el envío?");
});

test("rechaza un historial cuyo último mensaje no es del usuario", () => {
  const r = chatInputSchema.safeParse({ messages: [{ role: "assistant", content: "Hola" }] });
  assert.equal(r.success, false);
});

test("rechaza mensajes vacíos", () => {
  const r = chatInputSchema.safeParse({ messages: [{ role: "user", content: "" }] });
  assert.equal(r.success, false);
});