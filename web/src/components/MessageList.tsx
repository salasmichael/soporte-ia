import { useEffect, useRef } from "react";
import type { ChatState } from "../chatReducer";
import { MessageBubble } from "./MessageBubble";

const SUGGESTIONS = [
  "¿Cuánto cuesta el mouse ergonómico?",
  "¿En qué estado está mi pedido 1?",
  "¿Cuánto tarda el reembolso de una devolución?",
  "Quiero reclamar: mi pedido 1 lleva 10 días sin llegar",
];

interface Props {
  state: ChatState;
  onSend: (text: string, retry?: boolean) => void;
  onAction: (actionId: string, kind: "confirm" | "cancel") => void;
}

export function MessageList({ state, onSend, onAction }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.messages, state.sending]);

  const lastId = state.messages[state.messages.length - 1]?.id;

  return (
    <div className="messages" ref={ref} role="log" aria-label="Conversación" aria-live="polite">
      {state.messages.length === 0 && (
        <div className="empty">
          <p>¿En qué puedo ayudarte? Prueba con una de estas preguntas:</p>
          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => onSend(s)} disabled={state.sending}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {state.messages.map((m) => (
        <MessageBubble
          key={m.id}
          message={m}
          canRetry={m.id === lastId && !state.sending}
          onRetry={(text) => onSend(text, true)}
          onAction={onAction}
        />
      ))}

      {state.sending && (
        <div className="bubble assistant thinking" role="status">
          Pensando…
        </div>
      )}
    </div>
  );
}