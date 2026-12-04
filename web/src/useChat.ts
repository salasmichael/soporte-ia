import { useCallback, useReducer } from "react";
import { ApiError, cancelAction, confirmAction, describeError, sendMessage } from "./api";
import { chatReducer, initialState } from "./chatReducer";

let counter = 0;
const uid = () => `m${++counter}`;

export function describeResult(result: unknown): string {
  const ticketId = (result as { ticketId?: unknown } | null)?.ticketId;
  return typeof ticketId === "number" ? `Listo: se creó el ticket #${ticketId}.` : "Listo: la acción se ejecutó.";
}

export function useChat(customerId: number | undefined) {
  const [state, dispatch] = useReducer(chatReducer, initialState);

  const send = useCallback(
    async (text: string, retry = false) => {
      const message = text.trim();
      if (!message || state.sending) return;

      dispatch({ type: "send", id: uid(), text: message, retry });
      try {
        const response = await sendMessage({ message, conversationId: state.conversationId, customerId });
        dispatch({ type: "reply", id: uid(), response });
      } catch (err) {
        const e = err instanceof ApiError ? err : new ApiError(0, describeError(0));
        const gone = e.status === 404; // la conversación ya no existe: el reintento abrirá una nueva
        dispatch({
          type: "fail",
          id: uid(),
          error: gone ? "La conversación anterior ya no existe. Reintenta para empezar una nueva." : e.message,
          retryText: message,
          resetConversation: gone,
        });
      }
    },
    [state.conversationId, state.sending, customerId]
  );

  const resolveAction = useCallback(
    async (actionId: string, kind: "confirm" | "cancel") => {
      if (customerId === undefined) return;
      dispatch({ type: "action", actionId, status: "confirming" });
      try {
        if (kind === "confirm") {
          const out = await confirmAction(actionId, customerId);
          dispatch({ type: "action", actionId, status: "confirmed", note: describeResult(out.resultado) });
        } else {
          await cancelAction(actionId, customerId);
          dispatch({ type: "action", actionId, status: "cancelled", note: "Solicitud cancelada." });
        }
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 404) {
          dispatch({
            type: "action",
            actionId,
            status: "expired",
            note: "Esta solicitud ya no está disponible: expiró o ya se usó.",
          });
        } else if (status === 0) {
          // Sin respuesta del servidor: la acción puede seguir pendiente, se permite reintentar.
          dispatch({ type: "action", actionId, status: "pending", note: describeError(0) });
        } else {
          dispatch({
            type: "action",
            actionId,
            status: "failed",
            note: "No se pudo completar la acción. Un agente la revisará.",
          });
        }
      }
    },
    [customerId]
  );

  return { state, send, resolveAction };
}