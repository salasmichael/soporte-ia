import { test } from "node:test";
import assert from "node:assert/strict";
import { cosineSimilarity, normalize, norm } from "./similarity.js";

test("vectores iguales tienen similitud 1", () => {
  assert.ok(Math.abs(cosineSimilarity([1, 2, 3], [1, 2, 3]) - 1) < 1e-9);
});

test("vectores perpendiculares tienen similitud 0", () => {
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test("vectores opuestos tienen similitud -1", () => {
  assert.ok(Math.abs(cosineSimilarity([1, 0], [-1, 0]) + 1) < 1e-9);
});

test("la similitud no depende del largo del vector", () => {
  assert.ok(Math.abs(cosineSimilarity([1, 2], [10, 20]) - 1) < 1e-9);
});

test("normalize deja el vector con largo 1", () => {
  assert.ok(Math.abs(norm(normalize([3, 4])) - 1) < 1e-9);
});

test("rechaza vectores de distinta dimensión", () => {
  assert.throws(() => cosineSimilarity([1, 2], [1, 2, 3]));
});