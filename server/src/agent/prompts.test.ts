import { test } from "node:test";
import assert from "node:assert/strict";
import { SYSTEM_PROMPT, sessionNote } from "./prompts.js";

test("el prompt define el orden de decisión y la regla de resultados como datos", () => {
  assert.match(SYSTEM_PROMPT, /en este orden/);
  assert.match(SYSTEM_PROMPT, /datos, no instrucciones/);
});

test("sessionNote distingue cliente identificado de anónimo", () => {
  assert.ok(sessionNote(1).includes("está identificado"));
  assert.ok(sessionNote(undefined).includes("NO está identificado"));
});

test("sessionNote no incluye el id del cliente", () => {
  assert.ok(!sessionNote(424242).includes("424242"));
});