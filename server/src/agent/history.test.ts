import { test } from "node:test";
import assert from "node:assert/strict";
import { windowHistory, type HistoryMessage } from "./history.js";

const u = (content: string): HistoryMessage => ({ role: "user", content });
const a = (content: string): HistoryMessage => ({ role: "assistant", content });

test("conserva solo los últimos max mensajes", () => {
  const out = windowHistory([u("1"), a("2"), u("3"), a("4"), u("5")], 3);
  assert.deepEqual(out, [u("3"), a("4"), u("5")]);
});

test("descarta respuestas del asistente que quedan al inicio", () => {
  const out = windowHistory([u("1"), a("2"), u("3")], 2); // la ventana empieza en a("2")
  assert.deepEqual(out, [u("3")]);
});

test("une mensajes consecutivos del mismo rol para que el diálogo alterne", () => {
  const out = windowHistory([u("hola"), a("respuesta"), a("nota del sistema"), u("gracias")], 10);
  assert.deepEqual(out, [u("hola"), a("respuesta\n\nnota del sistema"), u("gracias")]);
});

test("devuelve vacío si no hay mensajes del usuario", () => {
  assert.deepEqual(windowHistory([a("hola")], 5), []);
  assert.deepEqual(windowHistory([], 5), []);
});

test("no modifica el arreglo original", () => {
  const original = [u("1"), a("2")];
  windowHistory(original, 1);
  assert.equal(original.length, 2);
});