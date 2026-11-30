import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { executeToolCall } from "./executor.js";
import type { Tool, ToolContext } from "./types.js";

const schema = z.object({ orderId: z.number().int().positive() });

function crearTool(execute: Tool<typeof schema>["execute"]): Tool<typeof schema> {
  return { name: "consultar", description: "d", schema, execute };
}

test("ejecuta la herramienta con argumentos válidos", async () => {
  const tool = crearTool(async ({ orderId }) => ({ id: orderId }));
  const r = await executeToolCall([tool], { name: "consultar", args: { orderId: 7 } }, {});
  assert.equal(r.result.isError, false);
  assert.deepEqual(r.result.result, { id: 7 });
  assert.equal(r.trace.ok, true);
});

test("rechaza argumentos inválidos sin ejecutar la herramienta", async () => {
  let ejecutada = false;
  const tool = crearTool(async () => {
    ejecutada = true;
    return {};
  });
  const r = await executeToolCall([tool], { name: "consultar", args: { orderId: "abc" } }, {});
  assert.equal(ejecutada, false);
  assert.equal(r.result.isError, true);
  assert.match(JSON.stringify(r.result.result), /Argumentos inválidos/);
});

test("rechaza una herramienta que no existe", async () => {
  const r = await executeToolCall([], { name: "borrar_todo", args: {} }, {});
  assert.equal(r.result.isError, true);
  assert.match(JSON.stringify(r.result.result), /no existe/);
});

test("un error interno no se filtra al modelo", async () => {
  const tool = crearTool(async () => {
    throw new Error("password de la base: 1234");
  });
  const original = console.error;
  console.error = () => {};
  const r = await executeToolCall([tool], { name: "consultar", args: { orderId: 1 } }, {});
  console.error = original;
  assert.equal(r.result.isError, true);
  assert.ok(!JSON.stringify(r.result.result).includes("password"));
});

test("el customerId viene del contexto y un customerId inventado por el modelo se descarta", async () => {
  let recibido: { args: unknown; ctx: ToolContext } | undefined;
  const tool = crearTool(async (args, ctx) => {
    recibido = { args, ctx };
    return {};
  });
  await executeToolCall(
    [tool],
    { name: "consultar", args: { orderId: 1, customerId: 99 } },
    { customerId: 2 }
  );
  assert.deepEqual(recibido?.args, { orderId: 1 });
  assert.equal(recibido?.ctx.customerId, 2);
});