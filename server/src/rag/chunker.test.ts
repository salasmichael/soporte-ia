import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkText } from "./chunker.js";

test("un texto corto queda en un solo fragmento", () => {
  assert.deepEqual(chunkText("Hola\n\nmundo", { maxChars: 100, overlap: 10 }), ["Hola\n\nmundo"]);
});

test("normaliza saltos de línea de Windows", () => {
  assert.deepEqual(chunkText("a\r\n\r\nb", { maxChars: 100, overlap: 0 }), ["a\n\nb"]);
});

test("ningún fragmento supera maxChars y no se pierde contenido", () => {
  const largo = Array.from({ length: 20 }, (_, i) => `Esta es la frase número ${i}.`).join(" ");
  const chunks = chunkText(largo, { maxChars: 100, overlap: 0 });
  assert.ok(chunks.length > 1);
  for (const c of chunks) assert.ok(c.length <= 100);
  for (let i = 0; i < 20; i++) {
    assert.ok(chunks.join(" ").includes(`frase número ${i}.`));
  }
});

test("el overlap repite el final del fragmento anterior", () => {
  const p = (n: number) => `palabra${n} `.repeat(8).trim();
  const chunks = chunkText([p(1), p(2), p(3)].join("\n\n"), { maxChars: 100, overlap: 20 });
  assert.equal(chunks.length, 3);
  for (const c of chunks) assert.ok(c.length <= 100);
  assert.ok(chunks[1].startsWith("palabra1"));
  assert.ok(chunks[1].includes("palabra2"));
  assert.ok(chunks[2].startsWith("palabra2"));
});

test("rechaza un overlap mayor o igual a maxChars", () => {
  assert.throws(() => chunkText("texto", { maxChars: 50, overlap: 50 }));
});