import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError, cancelAction, confirmAction, describeError, sendMessage } from "./api";

function mockFetch(impl: () => Promise<Response> | Response) {
  const fn = vi.fn(async () => impl());
  vi.stubGlobal("fetch", fn);
  return fn;
}

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" }, ...init });

afterEach(() => vi.unstubAllGlobals());

describe("sendMessage", () => {
  test("envía el cuerpo como JSON y devuelve la respuesta", async () => {
    const fetchMock = mockFetch(() => json({ conversationId: 5, reply: "Hola" }));
    const out = await sendMessage({ message: "Hola", customerId: 1 });

    expect(out).toMatchObject({ conversationId: 5, reply: "Hola" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/chat$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ message: "Hola", customerId: 1 });
  });

  test("429 incluye los segundos de espera", async () => {
    mockFetch(() => json({ error: "x" }, { status: 429, headers: { "Retry-After": "42" } }));
    await expect(sendMessage({ message: "a" })).rejects.toMatchObject({
      status: 429,
      retryAfterSec: 42,
      message: expect.stringContaining("42 s"),
    });
  });

  test("429 sin Retry-After usa un mensaje genérico", async () => {
    mockFetch(() => json({}, { status: 429 }));
    await expect(sendMessage({ message: "a" })).rejects.toMatchObject({
      status: 429,
      retryAfterSec: undefined,
      message: expect.stringContaining("unos segundos"),
    });
  });

  test("un fallo de red se reporta con status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await sendMessage({ message: "a" }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });

  test("502 y errores inesperados dan el mensaje de servicio no disponible", async () => {
    mockFetch(() => json({}, { status: 502 }));
    await expect(sendMessage({ message: "a" })).rejects.toMatchObject({
      status: 502,
      message: describeError(502),
    });
  });
});

describe("acciones", () => {
  test("confirmar hace POST a /actions/:id/confirm con el cliente", async () => {
    const fetchMock = mockFetch(() => json({ ok: true, resultado: { ticketId: 7 } }));
    const out = await confirmAction("abc", 1);
    expect(out.resultado).toEqual({ ticketId: 7 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/actions\/abc\/confirm$/);
    expect(JSON.parse(init.body as string)).toEqual({ customerId: 1 });
  });

  test("cancelar hace POST a /actions/:id/cancel", async () => {
    const fetchMock = mockFetch(() => json({ ok: true }));
    await cancelAction("abc", 1);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toMatch(/\/actions\/abc\/cancel$/);
  });

  test("404 llega como ApiError con status 404", async () => {
    mockFetch(() => json({}, { status: 404 }));
    await expect(confirmAction("abc", 1)).rejects.toMatchObject({ status: 404 });
  });
});