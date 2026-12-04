import { test } from "node:test";
import assert from "node:assert/strict";
import { RateLimiter } from "./rate-limit.js";

function limiter(max: number, windowMs: number) {
  const clock = { t: 1_000_000 };
  return { l: new RateLimiter(max, windowMs, () => clock.t), clock };
}

test("permite hasta el máximo y bloquea el siguiente", () => {
  const { l } = limiter(3, 60_000);
  assert.equal(l.check("ip").allowed, true);
  assert.equal(l.check("ip").allowed, true);
  assert.equal(l.check("ip").allowed, true);
  assert.equal(l.check("ip").allowed, false);
});

test("informa cuántos segundos faltan para poder reintentar", () => {
  const { l, clock } = limiter(1, 60_000);
  l.check("ip");
  clock.t += 20_000;
  assert.deepEqual(l.check("ip"), { allowed: false, retryAfterSec: 40 });
});

test("vuelve a permitir cuando pasa la ventana", () => {
  const { l, clock } = limiter(1, 60_000);
  l.check("ip");
  assert.equal(l.check("ip").allowed, false);
  clock.t += 60_001;
  assert.equal(l.check("ip").allowed, true);
});

test("cada clave tiene su propio contador", () => {
  const { l } = limiter(1, 60_000);
  assert.equal(l.check("a").allowed, true);
  assert.equal(l.check("b").allowed, true);
  assert.equal(l.check("a").allowed, false);
});

test("los intentos bloqueados no extienden el bloqueo", () => {
  const { l, clock } = limiter(1, 60_000);
  l.check("ip");
  for (let i = 0; i < 5; i++) {
    clock.t += 5_000;
    l.check("ip"); // intentos rechazados
  }
  clock.t += 35_001; // ya pasaron 60 s desde el único intento permitido
  assert.equal(l.check("ip").allowed, true);
});