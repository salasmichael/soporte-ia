import { test } from "node:test";
import assert from "node:assert/strict";
import { createKnowledgeTool } from "./knowledge.js";
import type { ToolSource } from "./types.js";

const hit = { documento: "envios", chunkIndex: 0, contenido: "Tardan de 2 a 5 días.", similitud: 0.81234 };

test("sin resultados relevantes devuelve encontrado: false y no registra fuentes", async () => {
  const tool = createKnowledgeTool(async () => []);
  const sources: ToolSource[] = [];
  const out = (await tool.execute({ pregunta: "receta de arepas" }, { sources })) as { encontrado: boolean };
  assert.equal(out.encontrado, false);
  assert.deepEqual(sources, []);
});

test("con resultados devuelve documento y contenido, sin la similitud", async () => {
  const tool = createKnowledgeTool(async () => [hit]);
  const out = await tool.execute({ pregunta: "tiempo de envío" }, {});
  assert.deepEqual(out, {
    encontrado: true,
    fragmentos: [{ documento: "envios", contenido: "Tardan de 2 a 5 días." }],
  });
  assert.ok(!JSON.stringify(out).includes("similitud"));
});

test("registra la fuente y su similitud en el contexto", async () => {
  const tool = createKnowledgeTool(async () => [hit]);
  const sources: ToolSource[] = [];
  await tool.execute({ pregunta: "tiempo de envío" }, { sources });
  assert.deepEqual(sources, [{ documento: "envios", similitud: 0.812 }]);
});

test("rechaza consultas demasiado cortas", () => {
  const tool = createKnowledgeTool(async () => []);
  assert.equal(tool.schema.safeParse({ pregunta: "a" }).success, false);
});