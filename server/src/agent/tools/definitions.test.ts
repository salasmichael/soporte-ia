import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { toToolDefs } from "./definitions.js";
import type { Tool } from "./types.js";

const schema = z.object({
  query: z.string().min(1).describe("Texto a buscar"),
});
const tool: Tool<typeof schema> = {
  name: "buscar",
  description: "Busca cosas",
  schema,
  async execute() {
    return {};
  },
};

test("genera un JSON Schema con propiedades, requeridos y descripciones", () => {
  const [def] = toToolDefs([tool]);
  assert.equal(def.name, "buscar");
  assert.equal(def.description, "Busca cosas");
  const params = def.parameters as {
    type: string;
    properties: Record<string, { type: string; description: string }>;
    required: string[];
  };
  assert.equal(params.type, "object");
  assert.equal(params.properties.query.type, "string");
  assert.equal(params.properties.query.description, "Texto a buscar");
  assert.deepEqual(params.required, ["query"]);
});

test("el esquema enviado al modelo no incluye $schema", () => {
  const [def] = toToolDefs([tool]);
  assert.ok(!("$schema" in def.parameters));
});