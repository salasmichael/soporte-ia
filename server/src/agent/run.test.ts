import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  MAX_ITERATIONS,
  MAX_TOOL_CALLS_PER_STEP,
  MAX_TOOL_FAILURES,
  runAgentTurn,
} from "./run.js";
import { FakeLLMProvider } from "../llm/fake.js";
import { createEscalationTool } from "./tools/escalation.js";
import type { Tool } from "./tools/types.js";

const buscarSchema = z.object({ query: z.string() });
const buscar: Tool<typeof buscarSchema> = {
  name: "buscar_productos",
  description: "d",
  schema: buscarSchema,
  async execute({ query }) {
    return { encontrados: [query] };
  },
};

const pedidoSchema = z.object({ orderId: z.number() });
const pedido: Tool<typeof pedidoSchema> = {
  name: "consultar_pedido",
  description: "d",
  schema: pedidoSchema,
  async execute({ orderId }) {
    return { id: orderId };
  },
};

const escalar = (spy?: { llamadas: number }) =>
  createEscalationTool(async () => {
    if (spy) spy.llamadas++;
    return { ticketId: 1, nuevo: true };
  });

const base = {
  messages: [{ role: "user" as const, content: "hola" }],
  system: "sys",
  ctx: { customerId: 1 },
};

const pideBuscar = (query = "x") => ({ toolCalls: [{ name: "buscar_productos", args: { query } }] });

test("sin tool calls hace una sola llamada al modelo", async () => {
  const fake = new FakeLLMProvider("Hola");
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar] });
  assert.equal(r.text, "Hola");
  assert.equal(fake.calls.length, 1);
  assert.deepEqual(r.trace, []);
  assert.equal(r.escalated, false);
  assert.equal(r.stoppedBy, undefined);
});

test("ejecuta una herramienta y vuelve al modelo con el resultado, con herramientas aún habilitadas", async () => {
  const fake = new FakeLLMProvider([pideBuscar("mouse"), "El mouse cuesta 34.50"]);
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar] });

  assert.equal(r.text, "El mouse cuesta 34.50");
  assert.equal(fake.calls.length, 2);
  assert.notEqual(fake.calls[1].options?.toolMode, "none");
  const ultimo = fake.calls[1].messages.at(-1);
  assert.equal(ultimo?.role, "tool");
  assert.deepEqual(r.trace.map((t) => [t.name, t.ok]), [["buscar_productos", true]]);
});

test("encadena herramientas: la segunda se pide viendo el resultado de la primera", async () => {
  const fake = new FakeLLMProvider([
    pideBuscar("mouse"),
    { toolCalls: [{ name: "consultar_pedido", args: { orderId: 1 } }] },
    "Listo",
  ]);
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar, pedido] });

  assert.equal(fake.calls.length, 3);
  assert.deepEqual(r.trace.map((t) => t.name), ["buscar_productos", "consultar_pedido"]);
  assert.equal(r.text, "Listo");
  // La tercera llamada ve el historial completo de las dos rondas
  assert.equal(fake.calls[2].messages.length, 1 + 2 + 2);
});

test("el modelo puede corregirse: un error de validación seguido de un acierto no corta el turno", async () => {
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "buscar_productos", args: { query: 123 } }] },
    pideBuscar("mouse"),
    "Encontrado",
  ]);
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar] });
  assert.deepEqual(r.trace.map((t) => t.ok), [false, true]);
  assert.equal(r.stoppedBy, undefined);
  assert.equal(r.text, "Encontrado");
});

test("al llegar al máximo de iteraciones hace una última llamada sin herramientas", async () => {
  const fake = new FakeLLMProvider([pideBuscar()]); // pide herramientas para siempre
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar] });

  assert.equal(r.stoppedBy, "limit");
  assert.equal(fake.calls.length, MAX_ITERATIONS + 1);
  const ultima = fake.calls.at(-1);
  assert.equal(ultima?.options?.toolMode, "none");
  assert.match(ultima?.options?.system ?? "", /límite de consultas/);
  assert.equal(r.text, "respuesta sin herramientas");
});

test("dos errores de herramientas cortan el loop y derivan a un humano desde el código", async () => {
  const spy = { llamadas: 0 };
  const malos = { toolCalls: [{ name: "buscar_productos", args: { query: 123 } }] };
  const fake = new FakeLLMProvider([malos]);
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar, escalar(spy)] });

  assert.equal(r.stoppedBy, "failures");
  assert.equal(fake.calls.length, MAX_TOOL_FAILURES + 1);
  assert.equal(spy.llamadas, 1);
  assert.equal(r.escalated, true);
  assert.equal(r.trace.at(-1)?.name, "escalar_a_humano");
  assert.match(fake.calls.at(-1)?.options?.system ?? "", /ya fue derivado/);
});

test("sin sesión no se puede derivar: se corta, pero no queda marcado como escalado", async () => {
  const malos = { toolCalls: [{ name: "buscar_productos", args: { query: 123 } }] };
  const fake = new FakeLLMProvider([malos]);
  const r = await runAgentTurn({ ...base, ctx: {}, provider: fake, tools: [buscar, escalar()] });
  assert.equal(r.stoppedBy, "failures");
  assert.equal(r.escalated, false);
  assert.match(fake.calls.at(-1)?.options?.system ?? "", /fallaron repetidamente/);
});

test("sin herramienta de escalamiento registrada no intenta derivar", async () => {
  const malos = { toolCalls: [{ name: "buscar_productos", args: { query: 123 } }] };
  const r = await runAgentTurn({ ...base, provider: new FakeLLMProvider([malos]), tools: [buscar] });
  assert.equal(r.stoppedBy, "failures");
  assert.ok(r.trace.every((t) => t.name === "buscar_productos"));
});

test("si el modelo escala por su cuenta, queda marcado y no se deriva dos veces", async () => {
  const spy = { llamadas: 0 };
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "escalar_a_humano", args: { motivo: "cliente molesto" } }] },
    "Te derivé con un agente",
  ]);
  const r = await runAgentTurn({ ...base, provider: fake, tools: [escalar(spy)] });
  assert.equal(r.escalated, true);
  assert.equal(spy.llamadas, 1);
  assert.equal(r.stoppedBy, undefined);
});

test("rechaza las herramientas que superan el máximo por paso, pero responde a todas", async () => {
  const calls = Array.from({ length: MAX_TOOL_CALLS_PER_STEP + 1 }, () => ({
    name: "buscar_productos",
    args: { query: "x" },
  }));
  const fake = new FakeLLMProvider([{ toolCalls: calls }, "listo"]);
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar] });
  assert.equal(r.trace.length, calls.length);
  assert.equal(r.trace.filter((t) => t.ok).length, MAX_TOOL_CALLS_PER_STEP);
  assert.equal(r.trace.filter((t) => !t.ok).length, 1);
});

test("suma el uso de tokens de todas las llamadas", async () => {
  const fake = new FakeLLMProvider([pideBuscar(), pideBuscar(), "ok"]);
  const r = await runAgentTurn({ ...base, provider: fake, tools: [buscar] });
  assert.equal(r.usage.totalTokens, 15 * 3);
});

test("si el modelo responde vacío usa un mensaje de respaldo", async () => {
  const r = await runAgentTurn({ ...base, provider: new FakeLLMProvider("   "), tools: [buscar] });
  assert.match(r.text, /reformular/);
});