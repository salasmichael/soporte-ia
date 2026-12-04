import { useState, type KeyboardEvent } from "react";

const MAX_LENGTH = 2000; // el mismo límite que valida el servidor

interface Props {
  disabled: boolean;
  placeholder: string;
  onSend: (text: string) => void;
}

export function Composer({ disabled, placeholder, onSend }: Props) {
  const [text, setText] = useState("");
  const canSend = !disabled && text.trim().length > 0;

  function submit() {
    if (!canSend) return;
    onSend(text);
    setText("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter envía; Shift+Enter inserta un salto de línea
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <div className="composer">
      <label htmlFor="mensaje" className="sr-only">
        Mensaje
      </label>
      <textarea
        id="mensaje"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        maxLength={MAX_LENGTH}
        rows={2}
        disabled={disabled}
      />
      <button type="button" className="primary" onClick={submit} disabled={!canSend}>
        Enviar
      </button>
      {text.length > MAX_LENGTH - 200 && (
        <span className="counter">
          {text.length}/{MAX_LENGTH}
        </span>
      )}
    </div>
  );
}