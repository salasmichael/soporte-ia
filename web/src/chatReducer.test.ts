import { describe, expect, test } from "vitest";
import type { ChatResponse } from "./api";
import { chatReducer, initialState, type ChatState } from "./chatReducer";

const response = (over: Partial<ChatResponse> = {}): ChatResponse => ({
  conversationId: 9,
  reply: "Hola",
  escalated: false,
  pendingActions: [],
  sources: [],
  toolCalls: [],
  usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
  ...over,
});

describe("chatReducer", () => {
  test("enviar agrega la burbuja del cliente y marca 'enviando'", () => {
    const s = chatReducer(initialState, { type: "send", id: "1", text: "Hola", retry: false });
    expect(s.sending).toBe(true);
    expect(s.messages).toEqual([{ id: "1", role: "user", text: "Hola" }]);
  });

  test("la respuesta guarda el conversationId y convierte las propuestas en acciones pendientes", () => {
    const s = chatReducer(initialState, {
      type: "reply",
      id: "2",
      response: response({
        pendingActions: [{ id: "a1", tool: "crear_ticket", resumen: "Crear ticket", expiresAt: "2030-01-01T00:00:00Z" }],
      }),
    });
    expect(s.conversationId).toBe(9);
    expect(s.sending).toBe(false);
    const m = s.messages[0];
    expect(m.role === "assistant" && m.actions[0]).toMatchObject({ id: "a1", status: "pending" });
  });

  test("una respuesta escalada activa el aviso y se mantiene", () => {
    let s = chatReducer(initialState, { type: "reply", id: "1", response: response({ escalated: true }) });
    expect(s.escalated).toBe(true);
    s = chatReducer(s, { type: "reply", id: "2", response: response({ escalated: false }) });
    expect(s.escalated).toBe(true);
  });

  test("un fallo agrega un mensaje de error con el texto a reintentar", () => {
    let s = chatReducer(initialState, { type: "send", id: "1", text: "Hola", retry: false });
    s = chatReducer(s, { type: "fail", id: "2", error: "Caído", retryText: "Hola", resetConversation: false });
    expect(s.sending).toBe(false);
    expect(s.messages.at(-1)).toEqual({ id: "2", role: "error", text: "Caído", retryText: "Hola" });
  });

  test("reintentar quita el error y NO duplica la burbuja del cliente", () => {
    let s = chatReducer(initialState, { type: "send", id: "1", text: "Hola", retry: false });
    s = chatReducer(s, { type: "fail", id: "2", error: "Caído", retryText: "Hola", resetConversation: false });
    s = chatReducer(s, { type: "send", id: "3", text: "Hola", retry: true });
    expect(s.messages.map((m) => m.role)).toEqual(["user"]);
    expect(s.sending).toBe(true);
  });

  test("resetConversation olvida el conversationId", () => {
    const base: ChatState = { ...initialState, conversationId: 4 };
    const s = chatReducer(base, { type: "fail", id: "1", error: "x", retryText: "y", resetConversation: true });
    expect(s.conversationId).toBeUndefined();
    const keep = chatReducer(base, { type: "fail", id: "1", error: "x", retryText: "y", resetConversation: false });
    expect(keep.conversationId).toBe(4);
  });

  test("el estado de una acción se actualiza solo en el mensaje que la contiene", () => {
    let s = chatReducer(initialState, {
      type: "reply",
      id: "1",
      response: response({
        pendingActions: [{ id: "a1", tool: "t", resumen: "r", expiresAt: "2030-01-01T00:00:00Z" }],
      }),
    });
    s = chatReducer(s, { type: "reply", id: "2", response: response() });
    s = chatReducer(s, { type: "action", actionId: "a1", status: "confirmed", note: "Listo" });

    const [first, second] = s.messages;
    expect(first.role === "assistant" && first.actions[0]).toMatchObject({ status: "confirmed", note: "Listo" });
    expect(second.role === "assistant" && second.actions).toEqual([]);
  });
});