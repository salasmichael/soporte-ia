import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { MAX_TOOL_CALLS_PER_TURN, runAgentTurn } from "./run.js";
import { FakeLLMProvider } from "../llm/fake.js";
import type { Tool } from "./tools/types.js";

const schema = z.object({ query: z.string() });
const buscar: Tool<typeof schema> = {
  name: "buscar_productos",
  description: "d",
  schema,
  async execute({ query }) {
    return { encontrados: [query] };
  },
};

const base = {
  tools: [buscar],
  messages: [{ role: "user" as const, content: "¿precio del mouse?" }],
  system: "sys",
  ctx: {},
};

test("sin tool calls hace una sola llamada al modelo", async () => {
  const fake = new FakeLLMProvider("Hola");
  const r = await runAgentTurn({ ...base, provider: fake });
  assert.equal(r.text, "Hola");
  assert.equal(fake.calls.length, 1);
  assert.deepEqual(r.trace, []);
});

test("ejecuta la herramienta y le devuelve el resultado al modelo", async () => {
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "buscar_productos", args: { query: "mouse" } }] },
    "El mouse cuesta 34.50",
  ]);
  const r = await runAgentTurn({ ...base, provider: fake });

  assert.equal(r.text, "El mouse cuesta 34.50");
  assert.equal(fake.calls.length, 2);
  assert.equal(fake.calls[0].options?.tools?.[0].name, "buscar_productos");

  const second = fake.calls[1];
  assert.equal(second.options?.toolMode, "none");
  const ultimo = second.messages[second.messages.length - 1];
  assert.equal(ultimo.role, "tool");
  if (ultimo.role === "tool") {
    assert.deepEqual(ultimo.results[0].result, { encontrados: ["mouse"] });
  }
  assert.deepEqual(r.trace.map((t) => [t.name, t.ok]), [["buscar_productos", true]]);
});

test("suma el uso de tokens de las dos llamadas", async () => {
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "buscar_productos", args: { query: "x" } }] },
    "ok",
  ]);
  const r = await runAgentTurn({ ...base, provider: fake });
  assert.equal(r.usage.totalTokens, 30);
});

test("rechaza las llamadas que superan el máximo por turno, pero responde a todas", async () => {
  const calls = Array.from({ length: MAX_TOOL_CALLS_PER_TURN + 2 }, () => ({
    name: "buscar_productos",
    args: { query: "x" },
  }));
  const fake = new FakeLLMProvider([{ toolCalls: calls }, "listo"]);
  const r = await runAgentTurn({ ...base, provider: fake });

  assert.equal(r.trace.length, calls.length);
  assert.equal(r.trace.filter((t) => t.ok).length, MAX_TOOL_CALLS_PER_TURN);
  assert.equal(r.trace.filter((t) => !t.ok).length, 2);
});

test("un argumento inválido llega al modelo como error, no rompe el turno", async () => {
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "buscar_productos", args: { query: 123 } }] },
    "No pude buscar",
  ]);
  const r = await runAgentTurn({ ...base, provider: fake });
  assert.equal(r.text, "No pude buscar");
  assert.equal(r.trace[0].ok, false);
});

test("si el modelo devuelve texto vacío tras las herramientas, usa un mensaje de respaldo", async () => {
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "buscar_productos", args: { query: "x" } }] },
    "   ",
  ]);
  const r = await runAgentTurn({ ...base, provider: fake });
  assert.match(r.text, /reformular/);
});