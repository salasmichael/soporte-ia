import type { ChatResponse, Proposal, Source, ToolTrace, Usage } from "./api";

export type ActionStatus = "pending" | "confirming" | "confirmed" | "cancelled" | "expired" | "failed";

export interface ActionView extends Proposal {
  status: ActionStatus;
  note?: string;
}

export type ChatMessage =
  | { id: string; role: "user"; text: string }
  | {
      id: string;
      role: "assistant";
      text: string;
      sources: Source[];
      toolCalls: ToolTrace[];
      usage: Usage;
      stoppedBy?: string;
      actions: ActionView[];
    }
  | { id: string; role: "error"; text: string; retryText: string };

export interface ChatState {
  conversationId?: number;
  messages: ChatMessage[];
  sending: boolean;
  escalated: boolean;
}

export type ChatAction =
  | { type: "send"; id: string; text: string; retry: boolean }
  | { type: "reply"; id: string; response: ChatResponse }
  | { type: "fail"; id: string; error: string; retryText: string; resetConversation: boolean }
  | { type: "action"; actionId: string; status: ActionStatus; note?: string };

export const initialState: ChatState = { messages: [], sending: false, escalated: false };

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "send": {
      // Al reintentar se quita el error y NO se duplica la burbuja del cliente:
      // el servidor no guarda nada cuando un turno falla, así que reenviar es seguro.
      const base = action.retry ? state.messages.filter((m) => m.role !== "error") : state.messages;
      const messages = action.retry ? base : [...base, { id: action.id, role: "user" as const, text: action.text }];
      return { ...state, messages, sending: true };
    }
    case "reply": {
      const r = action.response;
      return {
        ...state,
        conversationId: r.conversationId,
        escalated: state.escalated || r.escalated,
        sending: false,
        messages: [
          ...state.messages,
          {
            id: action.id,
            role: "assistant",
            text: r.reply,
            sources: r.sources,
            toolCalls: r.toolCalls,
            usage: r.usage,
            stoppedBy: r.stoppedBy,
            actions: r.pendingActions.map((p) => ({ ...p, status: "pending" as const })),
          },
        ],
      };
    }
    case "fail":
      return {
        ...state,
        sending: false,
        conversationId: action.resetConversation ? undefined : state.conversationId,
        messages: [
          ...state.messages,
          { id: action.id, role: "error", text: action.error, retryText: action.retryText },
        ],
      };
    case "action":
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.role === "assistant" && m.actions.some((a) => a.id === action.actionId)
            ? {
                ...m,
                actions: m.actions.map((a) =>
                  a.id === action.actionId ? { ...a, status: action.status, note: action.note } : a
                ),
              }
            : m
        ),
      };
  }
}