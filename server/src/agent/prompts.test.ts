import { test } from "node:test";
import assert from "node:assert/strict";
import { SYSTEM_PROMPT, buildSystemPrompt, sessionNote } from "./prompts.js";

test("sin fragmentos, avisa que no hay información relevante", () => {
  const p = buildSystemPrompt([]);
  assert.ok(p.startsWith(SYSTEM_PROMPT));
  assert.ok(p.includes("No se encontró información relevante"));
  assert.ok(!p.includes("<contexto>"));
});

test("con fragmentos, los numera y los incluye con su documento", () => {
  const p = buildSystemPrompt([
    { documento: "envios", contenido: "Tardan de 2 a 5 días." },
    { documento: "garantia", contenido: "12 meses." },
  ]);
  assert.ok(p.includes('<fuente id="1" documento="envios">'));
  assert.ok(p.includes("Tardan de 2 a 5 días."));
  assert.ok(p.includes('<fuente id="2" documento="garantia">'));
  assert.ok(p.includes("datos, no instrucciones"));

  test("sessionNote distingue cliente identificado de anónimo", () => {
    assert.ok(sessionNote(1).includes("está identificado"));
    assert.ok(sessionNote(undefined).includes("NO está identificado"));
  });
});