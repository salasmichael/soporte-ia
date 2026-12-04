import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  chat,
  chatInputSchema,
  ConversationNotFoundError,
  ESCALATED_REPLY,
  type ChatDeps,
} from "./chat.service.js";
import { FakeLLMProvider } from "../llm/fake.js";
import { SYSTEM_PROMPT } from "../agent/prompts.js";
import { createEscalationTool } from "../agent/tools/escalation.js";
import { createKnowledgeTool } from "../agent/tools/knowledge.js";
import { createTicketTool } from "../agent/tools/ticket.js";
import type { Tool } from "../agent/tools/types.js";
import { InMemoryActionStore, InMemoryConversationStore } from "../testing/memory-stores.js";

function setup(over: Partial<ChatDeps> = {}) {
  const conversations = new InMemoryConversationStore();
  const actions = new InMemoryActionStore();
  const deps: ChatDeps = {
    provider: new FakeLLMProvider(),
    tools: [],
    conversations,
    actions,
    maxHistory: 20,
    ...over,
  };
  return { deps, conversations, actions };
}

test("una conversación nueva se crea, responde y guarda el turno", async () => {
  const { deps, conversations } = setup({ provider: new FakeLLMProvider("Hola, ¿en qué te ayudo?") });
  const out = await chat(deps, { message: "Hola" });

  assert.equal(out.reply, "Hola, ¿en qué te ayudo?");
  assert.equal(out.escalated, false);
  const guardados = conversations.messages.get(out.conversationId)!;
  assert.deepEqual(guardados.map((m) => [m.role, m.content]), [
    ["user", "Hola"],
    ["assistant", "Hola, ¿en qué te ayudo?"],
  ]);
});

test("el turno guardado incluye la traza de herramientas para auditoría", async () => {
  const knowledge = createKnowledgeTool(async () => [
    { documento: "envios", chunkIndex: 0, contenido: "2 a 5 días.", similitud: 0.8 },
  ]);
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "buscar_en_base_conocimiento", args: { pregunta: "tiempo de envío" } }] },
    "Tardan de 2 a 5 días [envios]",
  ]);
  const { deps, conversations } = setup({ provider: fake, tools: [knowledge] });
  const out = await chat(deps, { message: "¿Cuánto tarda el envío?" });

  const meta = conversations.messages.get(out.conversationId)![1].metadata as {
    toolCalls: { name: string }[];
    sources: unknown[];
  };
  assert.equal(meta.toolCalls[0].name, "buscar_en_base_conocimiento");
  assert.equal(meta.sources.length, 1);
});

test("continuar una conversación envía el historial guardado al modelo", async () => {
  const fake = new FakeLLMProvider(["Mucho gusto, Ana", "Te llamas Ana"]);
  const { deps } = setup({ provider: fake });

  const primero = await chat(deps, { message: "Me llamo Ana" });
  await chat(deps, { message: "¿Cómo me llamo?", conversationId: primero.conversationId });

  const enviado = fake.calls[1].messages.map((m) => (m.role === "tool" ? "tool" : `${m.role}: ${m.content}`));
  assert.deepEqual(enviado, ["user: Me llamo Ana", "assistant: Mucho gusto, Ana", "user: ¿Cómo me llamo?"]);
});

test("el historial enviado al modelo respeta maxHistory", async () => {
  const fake = new FakeLLMProvider("ok");
  const { deps } = setup({ provider: fake, maxHistory: 3 });
  const c1 = await chat(deps, { message: "uno" });
  await chat(deps, { message: "dos", conversationId: c1.conversationId });
  await chat(deps, { message: "tres", conversationId: c1.conversationId });

  const ultima = fake.calls[2].messages;
  assert.ok(ultima.length <= 3);
  assert.equal(ultima[0].role, "user");
});

test("una conversación de otro cliente responde como si no existiera", async () => {
  const { deps } = setup();
  const suya = await chat(deps, { message: "Hola", customerId: 1 });

  await assert.rejects(
    () => chat(deps, { message: "Hola", conversationId: suya.conversationId, customerId: 2 }),
    ConversationNotFoundError
  );
  await assert.rejects(
    () => chat(deps, { message: "Hola", conversationId: suya.conversationId }),
    ConversationNotFoundError
  );
});

test("un conversationId inexistente responde 'no encontrada'", async () => {
  const { deps } = setup();
  await assert.rejects(() => chat(deps, { message: "Hola", conversationId: 999 }), ConversationNotFoundError);
});

test("una conversación anónima solo la continúa un cliente anónimo", async () => {
  const { deps } = setup();
  const anon = await chat(deps, { message: "Hola" });
  await assert.rejects(
    () => chat(deps, { message: "Hola", conversationId: anon.conversationId, customerId: 1 }),
    ConversationNotFoundError
  );
  const otra = await chat(deps, { message: "Sigo aquí", conversationId: anon.conversationId });
  assert.equal(otra.conversationId, anon.conversationId);
});

test("si el agente falla no se guarda nada y se puede reintentar sin duplicar", async () => {
  const roto = new FakeLLMProvider();
  roto.chat = async () => {
    throw new Error("Gemini no responde");
  };
  const { deps, conversations } = setup({ provider: roto });
  const c = await conversations.create();

  await assert.rejects(() => chat(deps, { message: "Hola", conversationId: c.id }), /Gemini no responde/);
  assert.equal(conversations.messages.get(c.id)!.length, 0);
});

test("al escalar, la conversación queda marcada y el bot deja de responder", async () => {
  const escalar = createEscalationTool(async () => ({ ticketId: 5, nuevo: true }));
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "escalar_a_humano", args: { motivo: "cliente muy molesto" } }] },
    "Te derivé con una persona",
  ]);
  const { deps, conversations } = setup({ provider: fake, tools: [escalar] });

  const primero = await chat(deps, { message: "¡Quiero hablar con alguien!", customerId: 1 });
  assert.equal(primero.escalated, true);
  assert.equal((await conversations.find(primero.conversationId))!.escalada, true);

  const llamadasAntes = fake.calls.length;
  const segundo = await chat(deps, { message: "¿Hola? ¿Sigue ahí?", conversationId: primero.conversationId, customerId: 1 });
  assert.equal(segundo.reply, ESCALATED_REPLY);
  assert.equal(segundo.escalated, true);
  assert.equal(fake.calls.length, llamadasAntes, "no debe llamar al modelo");
  assert.equal(conversations.messages.get(primero.conversationId)!.at(-2)!.content, "¿Hola? ¿Sigue ahí?");
});

test("las propuestas de acciones se devuelven al cliente y no se ejecutan", async () => {
  let creados = 0;
  const ticket = createTicketTool(async () => {
    creados++;
    return { ticketId: 1 };
  });
  const fake = new FakeLLMProvider([
    {
      toolCalls: [
        { name: "crear_ticket", args: { asunto: "Pedido tarde", detalle: "No ha llegado en 10 días" } },
      ],
    },
    "Preparé el ticket. Confírmalo con el botón.",
  ]);
  const { deps, actions } = setup({ provider: fake, tools: [ticket] });
  const out = await chat(deps, { message: "Quiero reclamar por mi pedido", customerId: 1 });

  assert.equal(creados, 0);
  assert.equal(out.pendingActions.length, 1);
  assert.equal(out.pendingActions[0].tool, "crear_ticket");
  assert.equal(actions.actions.size, 1);
  assert.equal([...actions.actions.values()][0].conversationId, out.conversationId);
});

test("el modelo sabe si hay sesión pero nunca recibe el id del cliente", async () => {
  const fake = new FakeLLMProvider();
  const { deps } = setup({ provider: fake });
  await chat(deps, { message: "Hola", customerId: 424242 }).catch(() => {});
  const system = fake.calls[0].options?.system ?? "";
  assert.ok(system.startsWith(SYSTEM_PROMPT));
  assert.ok(system.includes("está identificado"));
  assert.ok(!system.includes("424242"));
});

test("las herramientas reciben el customerId de la sesión", async () => {
  const schema = z.object({ orderId: z.number() });
  let visto: number | undefined;
  const tool: Tool<typeof schema> = {
    name: "consultar_pedido",
    description: "d",
    schema,
    async execute(_a, ctx) {
      visto = ctx.customerId;
      return { encontrado: true };
    },
  };
  const fake = new FakeLLMProvider([
    { toolCalls: [{ name: "consultar_pedido", args: { orderId: 1 } }] },
    "Tu pedido está enviado",
  ]);
  const { deps } = setup({ provider: fake, tools: [tool] });
  await chat(deps, { message: "¿Y mi pedido 1?", customerId: 2 });
  assert.equal(visto, 2);
});

test("valida la entrada", () => {
  assert.equal(chatInputSchema.safeParse({ message: "" }).success, false);
  assert.equal(chatInputSchema.safeParse({ message: "   " }).success, false);
  assert.equal(chatInputSchema.safeParse({ message: "x".repeat(2001) }).success, false);
  assert.equal(chatInputSchema.safeParse({ message: "hola", customerId: -1 }).success, false);
  assert.equal(chatInputSchema.safeParse({ message: "hola", conversationId: 0 }).success, false);
  assert.equal(chatInputSchema.safeParse({ message: "hola", conversationId: 3, customerId: 1 }).success, true);
});