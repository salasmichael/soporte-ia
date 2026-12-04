import { test } from "node:test";
import assert from "node:assert/strict";
import { SYSTEM_PROMPT } from "../prompts.js";
import { toToolDefs } from "./definitions.js";
import { createTools } from "./index.js";

const tools = createTools({ retrieve: async () => [] });

test("el registro tiene las cinco herramientas esperadas", () => {
  assert.deepEqual(
    tools.map((t) => t.name).sort(),
    ["buscar_en_base_conocimiento", "buscar_productos", "consultar_pedido", "crear_ticket", "escalar_a_humano"]
  );
});

test("el system prompt menciona cada herramienta registrada (detecta renombres)", () => {
  for (const t of tools) assert.ok(SYSTEM_PROMPT.includes(t.name), `El prompt no menciona ${t.name}`);
});

test("todas las herramientas se convierten a JSON Schema con descripción", () => {
  for (const d of toToolDefs(tools)) {
    assert.ok(d.description.length > 40, `${d.name}: descripción muy corta`);
    assert.equal((d.parameters as { type: string }).type, "object");
  }
});

test("ninguna herramienta expone customerId al modelo", () => {
  for (const d of toToolDefs(tools)) {
    assert.ok(!JSON.stringify(d.parameters).includes("customerId"), `${d.name} expone customerId`);
  }
});

test("solo crear_ticket requiere confirmación", () => {
  assert.deepEqual(
    tools.filter((t) => t.requiresConfirmation).map((t) => t.name),
    ["crear_ticket"]
  );
});