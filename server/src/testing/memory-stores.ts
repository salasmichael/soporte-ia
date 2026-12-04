import { randomUUID } from "node:crypto";
import type {
  ActionStore,
  ConversationStore,
  NewPendingAction,
  PendingAction,
  StoredConversation,
  StoredMessage,
} from "../services/stores.js";

export class InMemoryConversationStore implements ConversationStore {
  conversations = new Map<number, StoredConversation>();
  messages = new Map<number, { role: "user" | "assistant"; content: string; metadata: Record<string, unknown> }[]>();
  failNextAppendTurn = false;
  private nextId = 1;

  async create(customerId?: number) {
    const c = { id: this.nextId++, customerId: customerId ?? null, escalada: false };
    this.conversations.set(c.id, c);
    this.messages.set(c.id, []);
    return { ...c };
  }

  async find(id: number) {
    const c = this.conversations.get(id);
    return c ? { ...c } : null;
  }

  async recentMessages(conversationId: number, limit: number): Promise<StoredMessage[]> {
    return (this.messages.get(conversationId) ?? [])
      .slice(-limit)
      .map(({ role, content }) => ({ role, content }));
  }

  async appendTurn(
    conversationId: number,
    turn: { user: string; assistant: string; metadata: Record<string, unknown> }
  ) {
    if (this.failNextAppendTurn) {
      this.failNextAppendTurn = false;
      throw new Error("fallo simulado al guardar");
    }
    const list = this.messages.get(conversationId) ?? [];
    list.push({ role: "user", content: turn.user, metadata: {} });
    list.push({ role: "assistant", content: turn.assistant, metadata: turn.metadata });
    this.messages.set(conversationId, list);
  }

  async appendAssistantNote(conversationId: number, content: string) {
    const list = this.messages.get(conversationId) ?? [];
    list.push({ role: "assistant", content, metadata: {} });
    this.messages.set(conversationId, list);
  }

  async markEscalated(conversationId: number) {
    const c = this.conversations.get(conversationId);
    if (c) c.escalada = true;
  }
}

type ActionState = "pendiente" | "confirmada" | "cancelada" | "fallida";

export class InMemoryActionStore implements ActionStore {
  actions = new Map<string, PendingAction & { estado: ActionState }>();

  constructor(
    private ttlMinutes = 15,
    private now: () => number = Date.now
  ) {}

  async create(input: NewPendingAction) {
    for (const a of this.actions.values()) {
      if (
        a.customerId === input.customerId &&
        a.tool === input.tool &&
        a.estado === "pendiente" &&
        a.expiresAt.getTime() > this.now() &&
        JSON.stringify(a.args) === JSON.stringify(input.args)
      ) {
        return a;
      }
    }
    const a = {
      ...input,
      id: randomUUID(),
      expiresAt: new Date(this.now() + this.ttlMinutes * 60_000),
      estado: "pendiente" as ActionState,
    };
    this.actions.set(a.id, a);
    return a;
  }

  async claim(id: string, customerId: number) {
    const a = this.actions.get(id);
    if (!a || a.customerId !== customerId || a.estado !== "pendiente" || a.expiresAt.getTime() <= this.now()) {
      return null;
    }
    a.estado = "confirmada";
    return a;
  }

  async markFailed(id: string) {
    const a = this.actions.get(id);
    if (a) a.estado = "fallida";
  }

  async cancel(id: string, customerId: number) {
    const a = this.actions.get(id);
    if (!a || a.customerId !== customerId || a.estado !== "pendiente" || a.expiresAt.getTime() <= this.now()) {
      return false;
    }
    a.estado = "cancelada";
    return true;
  }
}