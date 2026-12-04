import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "./App";

type Handler = (url: string, body: any) => Response | Promise<Response>;

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" }, ...init });

const chatReply = (over: Record<string, unknown> = {}) => ({
  conversationId: 1,
  reply: "Hola, ¿en qué te ayudo?",
  escalated: false,
  pendingActions: [],
  sources: [],
  toolCalls: [],
  usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
  ...over,
});

const proposal = {
  id: "11111111-1111-4111-8111-111111111111",
  tool: "crear_ticket",
  resumen: "Crear ticket de soporte «Pedido tarde»: No llega",
  expiresAt: "2030-01-01T12:00:00.000Z",
};

let calls: { url: string; body: any }[] = [];

function mockApi(handler: Handler) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const body = JSON.parse((init.body as string) ?? "{}");
      calls.push({ url, body });
      return handler(url, body);
    })
  );
}

async function escribir(user: ReturnType<typeof userEvent.setup>, texto: string) {
  await user.type(screen.getByLabelText("Mensaje"), texto);
  await user.click(screen.getByRole("button", { name: "Enviar" }));
}

beforeEach(() => {
  Element.prototype.scrollTo = Element.prototype.scrollTo ?? (() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("chat", () => {
  test("envía el mensaje con el cliente seleccionado y muestra la respuesta", async () => {
    mockApi(() => json(chatReply()));
    const user = userEvent.setup();
    render(<App />);

    await escribir(user, "Hola");

    expect(await screen.findByText("Hola, ¿en qué te ayudo?")).toBeInTheDocument();
    expect(calls[0].url).toMatch(/\/chat$/);
    expect(calls[0].body).toEqual({ message: "Hola", customerId: 1 });
  });

  test("el segundo mensaje continúa la misma conversación", async () => {
    mockApi(() => json(chatReply({ conversationId: 7 })));
    const user = userEvent.setup();
    render(<App />);

    await escribir(user, "Hola");
    await screen.findByText("Hola, ¿en qué te ayudo?");
    await escribir(user, "Otra cosa");
    await waitFor(() => expect(calls).toHaveLength(2));

    expect(calls[0].body.conversationId).toBeUndefined();
    expect(calls[1].body.conversationId).toBe(7);
  });

  test("las sugerencias envían la pregunta", async () => {
    mockApi(() => json(chatReply()));
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Cuánto cuesta el mouse/ }));
    await waitFor(() => expect(calls[0].body.message).toBe("¿Cuánto cuesta el mouse ergonómico?"));
  });

  test("Enter envía y Shift+Enter no", async () => {
    mockApi(() => json(chatReply()));
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText("Mensaje"), "línea 1{Shift>}{Enter}{/Shift}línea 2");
    expect(calls).toHaveLength(0);
    await user.keyboard("{Enter}");
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body.message).toBe("línea 1\nlínea 2");
  });

  test("mientras responde, muestra 'Pensando…' y bloquea el envío", async () => {
    let liberar!: (r: Response) => void;
    mockApi(() => new Promise<Response>((res) => (liberar = res)));
    const user = userEvent.setup();
    render(<App />);

    await escribir(user, "Hola");
    expect(await screen.findByText("Pensando…")).toBeInTheDocument();
    expect(screen.getByLabelText("Mensaje")).toBeDisabled();

    liberar(json(chatReply()));
    expect(await screen.findByText("Hola, ¿en qué te ayudo?")).toBeInTheDocument();
    expect(screen.queryByText("Pensando…")).not.toBeInTheDocument();
  });

  test("muestra las fuentes y el detalle de herramientas", async () => {
    mockApi(() =>
      json(
        chatReply({
          reply: "Tardan de 2 a 5 días [envios]",
          sources: [{ documento: "envios", similitud: 0.8 }],
          toolCalls: [{ name: "buscar_en_base_conocimiento", args: { pregunta: "tiempo" }, ok: true, ms: 120 }],
        })
      )
    );
    const user = userEvent.setup();
    render(<App />);
    await escribir(user, "¿Cuánto tarda el envío?");

    expect(await screen.findByText("envios", { selector: ".chip" })).toBeInTheDocument();
    expect(screen.getByText("buscar_en_base_conocimiento")).toBeInTheDocument();
  });

  test("el texto del modelo no se interpreta como HTML", async () => {
    mockApi(() => json(chatReply({ reply: '<img src=x onerror="alert(1)"> <b>negrita</b>' })));
    const user = userEvent.setup();
    const { container } = render(<App />);
    await escribir(user, "Hola");

    await screen.findByText(/negrita/);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".bubble.assistant b")).toBeNull();
  });
});

describe("errores", () => {
  test("un fallo muestra el error y 'Reintentar' reenvía sin duplicar la burbuja", async () => {
    let n = 0;
    mockApi(() => (++n === 1 ? json({}, { status: 502 }) : json(chatReply())));
    const user = userEvent.setup();
    render(<App />);

    await escribir(user, "Hola");
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("El servicio no está disponible");

    await user.click(within(alerta).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("Hola, ¿en qué te ayudo?")).toBeInTheDocument();
    expect(screen.getAllByText("Hola")).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("429 indica cuánto esperar", async () => {
    mockApi(() => json({}, { status: 429, headers: { "Retry-After": "30" } }));
    const user = userEvent.setup();
    render(<App />);
    await escribir(user, "Hola");
    expect(await screen.findByRole("alert")).toHaveTextContent("30 s");
  });

  test("si la conversación ya no existe, el reintento abre una nueva", async () => {
    let n = 0;
    mockApi(() => {
      n++;
      if (n === 1) return json(chatReply({ conversationId: 3 }));
      if (n === 2) return json({}, { status: 404 });
      return json(chatReply({ conversationId: 4 }));
    });
    const user = userEvent.setup();
    render(<App />);

    await escribir(user, "Hola");
    await screen.findByText("Hola, ¿en qué te ayudo?");
    await escribir(user, "Sigo aquí");
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("ya no existe");

    await user.click(within(alerta).getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[1].body.conversationId).toBe(3);
    expect(calls[2].body.conversationId).toBeUndefined();
  });
});

describe("acciones con confirmación", () => {
  async function conPropuesta(handler?: Handler) {
    mockApi((url, body) => {
      if (url.includes("/actions/")) return handler!(url, body);
      return json(chatReply({ reply: "Preparé el ticket.", pendingActions: [proposal] }));
    });
    const user = userEvent.setup();
    render(<App />);
    await escribir(user, "Quiero reclamar");
    await screen.findByText(proposal.resumen);
    return user;
  }

  test("muestra la tarjeta con el resumen y los botones", async () => {
    await conPropuesta(() => json({}));
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled();
  });

  test("confirmar llama al endpoint con el cliente y muestra el ticket creado", async () => {
    const user = await conPropuesta(() => json({ ok: true, resultado: { creado: true, ticketId: 7 } }));
    await user.click(screen.getByRole("button", { name: "Confirmar" }));

    expect(await screen.findByText("Listo: se creó el ticket #7.")).toBeInTheDocument();
    const call = calls.find((c) => c.url.includes("/actions/"))!;
    expect(call.url).toMatch(new RegExp(`/actions/${proposal.id}/confirm$`));
    expect(call.body).toEqual({ customerId: 1 });
    expect(screen.queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
  });

  test("cancelar cierra la tarjeta", async () => {
    const user = await conPropuesta(() => json({ ok: true }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(await screen.findByText("Solicitud cancelada.")).toBeInTheDocument();
    expect(calls.at(-1)!.url).toMatch(/\/cancel$/);
  });

  test("si ya expiró o se usó (404) lo indica y no deja reintentar", async () => {
    const user = await conPropuesta(() => json({}, { status: 404 }));
    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByText(/ya no está disponible/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
  });

  test("si falla la red, la acción sigue pendiente y se puede reintentar", async () => {
    mockApi((url) => {
      if (url.includes("/actions/")) throw new TypeError("Failed to fetch");
      return json(chatReply({ reply: "Preparé el ticket.", pendingActions: [proposal] }));
    });
    const user = userEvent.setup();
    render(<App />);
    await escribir(user, "Quiero reclamar");
    await screen.findByText(proposal.resumen);

    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByText(/No se pudo conectar/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeEnabled();
  });

  test("un error del servidor al ejecutar deja la acción con error", async () => {
    const user = await conPropuesta(() => json({}, { status: 500 }));
    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByText(/Un agente la revisará/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
  });
});

describe("sesión y escalamiento", () => {
  test("cambiar de cliente empieza una conversación nueva y limpia el historial", async () => {
    mockApi(() => json(chatReply({ conversationId: 5 })));
    const user = userEvent.setup();
    render(<App />);

    await escribir(user, "Hola");
    await screen.findByText("Hola, ¿en qué te ayudo?");

    await user.selectOptions(screen.getByLabelText(/Cliente/), "2");
    expect(screen.queryByText("Hola, ¿en qué te ayudo?")).not.toBeInTheDocument();

    await escribir(user, "Hola otra vez");
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].body).toEqual({ message: "Hola otra vez", customerId: 2 });
  });

  test("'Sin sesión' no envía customerId", async () => {
    mockApi(() => json(chatReply()));
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByLabelText(/Cliente/), "");
    await escribir(user, "Hola");
    await waitFor(() => expect(calls).toHaveLength(1));
    expect("customerId" in calls[0].body).toBe(false);
  });

  test("'Nueva conversación' reinicia el chat", async () => {
    mockApi(() => json(chatReply({ conversationId: 5 })));
    const user = userEvent.setup();
    render(<App />);

    await escribir(user, "Hola");
    await screen.findByText("Hola, ¿en qué te ayudo?");
    await user.click(screen.getByRole("button", { name: "Nueva conversación" }));
    expect(screen.queryByText("Hola, ¿en qué te ayudo?")).not.toBeInTheDocument();

    await escribir(user, "Hola");
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].body.conversationId).toBeUndefined();
  });

  test("una respuesta escalada muestra el aviso", async () => {
    mockApi(() => json(chatReply({ reply: "Te derivé con una persona", escalated: true })));
    const user = userEvent.setup();
    render(<App />);
    await escribir(user, "Quiero hablar con alguien");

    expect(await screen.findByText(/derivado a un agente humano/)).toBeInTheDocument();
    expect(screen.getByLabelText("Mensaje")).toHaveAttribute("placeholder", expect.stringContaining("agente"));
  });
});