const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
const REQUEST_TIMEOUT_MS = 120_000; // un turno del agente puede encadenar varias llamadas al modelo

export interface ToolTrace {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  ms: number;
}

export interface Source {
  documento: string;
  similitud: number;
}

export interface Proposal {
  id: string;
  tool: string;
  resumen: string;
  expiresAt: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface ChatRequest {
  message: string;
  conversationId?: number;
  customerId?: number;
}

export interface ChatResponse {
  conversationId: number;
  reply: string;
  escalated: boolean;
  stoppedBy?: "limit" | "failures";
  pendingActions: Proposal[];
  sources: Source[];
  toolCalls: ToolTrace[];
  usage: Usage;
  finishReason?: string;
}

export class ApiError extends Error {
  constructor(
    public status: number, // 0 = no hubo respuesta (red caída o tiempo agotado)
    message: string,
    public retryAfterSec?: number
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function describeError(status: number, retryAfterSec?: number): string {
  switch (status) {
    case 0:
      return "No se pudo conectar con el servidor. Revisa que esté en marcha.";
    case 400:
      return "El mensaje no es válido (máximo 2000 caracteres).";
    case 404:
      return "No se encontró lo que buscabas.";
    case 429:
      return retryAfterSec
        ? `Demasiadas solicitudes. Intenta de nuevo en ${retryAfterSec} s.`
        : "Demasiadas solicitudes. Intenta de nuevo en unos segundos.";
    default:
      return "El servicio no está disponible. Intenta de nuevo.";
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(
      0,
      controller.signal.aborted ? "La respuesta tardó demasiado. Intenta de nuevo." : describeError(0)
    );
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const retry = Number(res.headers.get("Retry-After")) || undefined;
    throw new ApiError(res.status, describeError(res.status, retry), retry);
  }
  return (await res.json()) as T;
}

export const sendMessage = (req: ChatRequest) => post<ChatResponse>("/chat", req);

export const confirmAction = (id: string, customerId: number) =>
  post<{ ok: true; resultado: unknown }>(`/actions/${id}/confirm`, { customerId });

export const cancelAction = (id: string, customerId: number) =>
  post<{ ok: true }>(`/actions/${id}/cancel`, { customerId });