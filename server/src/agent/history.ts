export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

// Prepara el historial que se le envía al modelo:
// 1. conserva solo los últimos `max` mensajes (controla costo y contexto),
// 2. descarta respuestas del asistente al inicio (el diálogo debe empezar con el cliente),
// 3. une mensajes consecutivos del mismo rol (el diálogo debe alternar).
export function windowHistory(messages: HistoryMessage[], max: number): HistoryMessage[] {
  const recent = messages.slice(-max);
  const start = recent.findIndex((m) => m.role === "user");
  if (start === -1) return [];

  const out: HistoryMessage[] = [];
  for (const m of recent.slice(start)) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) {
      out[out.length - 1] = { role: m.role, content: `${last.content}\n\n${m.content}` };
    } else {
      out.push({ ...m });
    }
  }
  return out;
}