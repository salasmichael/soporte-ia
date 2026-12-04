export interface StoredConversation {
  id: number;
  customerId: number | null;
  escalada: boolean;
}

export interface StoredMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ConversationStore {
  create(customerId?: number): Promise<StoredConversation>;
  find(id: number): Promise<StoredConversation | null>;
  recentMessages(conversationId: number, limit: number): Promise<StoredMessage[]>;
  // Guarda el mensaje del cliente y la respuesta juntos: o se guardan los dos o ninguno.
  appendTurn(
    conversationId: number,
    turn: { user: string; assistant: string; metadata: Record<string, unknown> }
  ): Promise<void>;
  appendAssistantNote(conversationId: number, content: string): Promise<void>;
  markEscalated(conversationId: number): Promise<void>;
}

export interface NewPendingAction {
  customerId: number;
  conversationId?: number;
  tool: string;
  args: Record<string, unknown>;
  resumen: string;
}

export interface PendingAction extends NewPendingAction {
  id: string;
  expiresAt: Date;
}

export interface ActionStore {
  // Idempotente: si ya hay una acción pendiente idéntica del mismo cliente, la devuelve.
  create(input: NewPendingAction): Promise<PendingAction>;
  // Atómico: solo la primera llamada sobre una acción vigente y del cliente correcto gana.
  claim(id: string, customerId: number): Promise<PendingAction | null>;
  markFailed(id: string): Promise<void>;
  cancel(id: string, customerId: number): Promise<boolean>;
}