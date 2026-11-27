import { test } from "node:test";
import assert from "node:assert/strict";
import { filterRelevant } from "./relevance.js";

const hits = [{ similitud: 0.8 }, { similitud: 0.6 }, { similitud: 0.4 }];

test("descarta los resultados por debajo del umbral", () => {
  assert.deepEqual(filterRelevant(hits, 0.5), [{ similitud: 0.8 }, { similitud: 0.6 }]);
});

test("el umbral es inclusivo", () => {
  assert.equal(filterRelevant(hits, 0.6).length, 2);
});

test("devuelve vacío si nada supera el umbral", () => {
  assert.deepEqual(filterRelevant(hits, 0.9), []);
});