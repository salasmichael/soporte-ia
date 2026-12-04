import type { ChatMessage } from "../chatReducer";
import { ActionCard } from "./ActionCard";

interface Props {
  message: ChatMessage;
  canRetry: boolean;
  onRetry: (text: string) => void;
  onAction: (actionId: string, kind: "confirm" | "cancel") => void;
}

export function MessageBubble({ message, canRetry, onRetry, onAction }: Props) {
  if (message.role === "user") {
    return <div className="bubble user">{message.text}</div>;
  }

  if (message.role === "error") {
    return (
      <div className="bubble error" role="alert">
        <p>{message.text}</p>
        {canRetry && (
          <button type="button" onClick={() => onRetry(message.retryText)}>
            Reintentar
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bubble assistant">
      {/* React escapa el texto: lo que escriba el modelo nunca se interpreta como HTML */}
      <p className="text">{message.text}</p>

      {message.sources.length > 0 && (
        <p className="sources">
          Fuentes:{" "}
          {[...new Set(message.sources.map((s) => s.documento))].map((d) => (
            <span key={d} className="chip">
              {d}
            </span>
          ))}
        </p>
      )}

      {message.actions.map((a) => (
        <ActionCard
          key={a.id}
          action={a}
          onConfirm={() => onAction(a.id, "confirm")}
          onCancel={() => onAction(a.id, "cancel")}
        />
      ))}

      <details className="tech">
        <summary>Cómo respondió</summary>
        {message.toolCalls.length === 0 ? (
          <p>Respondió directamente, sin usar herramientas.</p>
        ) : (
          <ul>
            {message.toolCalls.map((t, i) => (
              <li key={i}>
                <code>{t.name}</code> {t.ok ? "✓" : "✗"} · {t.ms} ms
                <br />
                <small>{JSON.stringify(t.args)}</small>
              </li>
            ))}
          </ul>
        )}
        <p>
          Tokens: {message.usage.inputTokens} entrada · {message.usage.outputTokens} salida
          {message.stoppedBy ? ` · cortado por: ${message.stoppedBy}` : ""}
        </p>
      </details>
    </div>
  );
}