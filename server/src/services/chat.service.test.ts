import { test } from "node:test";
import assert from "node:assert/strict";
import { chat, chatInputSchema } from "./chat.service.js";
import { FakeLLMProvider } from "../llm/fake.js";
import { SYSTEM_PROMPT } from "../agent/prompts.js";

test("envía el system prompt y devuelve la respuesta del modelo", async () => {
  const fake = new FakeLLMProvider("Hola, ¿en qué te ayudo?");
  const out = await chat(fake, { messages: [{ role: "user", content: "Hola" }] });

  assert.equal(out.reply, "Hola, ¿en qué te ayudo?");
  assert.equal(fake.calls[0].options?.system, SYSTEM_PROMPT);
  assert.equal(fake.calls[0].messages.length, 1);
});

test("rechaza un historial cuyo último mensaje no es del usuario", () => {
  const r = chatInputSchema.safeParse({
    messages: [{ role: "assistant", content: "Hola" }],
  });
  assert.equal(r.success, false);
});

test("rechaza mensajes vacíos", () => {
  const r = chatInputSchema.safeParse({ messages: [{ role: "user", content: "" }] });
  assert.equal(r.success, false);
});