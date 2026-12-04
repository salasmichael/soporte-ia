import { useChat } from "../useChat";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";

export function Chat({ customerId }: { customerId: number | undefined }) {
  const { state, send, resolveAction } = useChat(customerId);

  return (
    <>
      {state.escalated && (
        <div className="banner" role="status">
          Tu caso fue derivado a un agente humano. Te contactará pronto.
        </div>
      )}
      <MessageList state={state} onSend={send} onAction={resolveAction} />
      <Composer
        disabled={state.sending}
        placeholder={state.escalated ? "Escribe un mensaje para el agente…" : "Escribe tu mensaje…"}
        onSend={(t) => send(t)}
      />
    </>
  );
}