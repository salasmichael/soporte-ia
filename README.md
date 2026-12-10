# Asistente de soporte con IA

> Chat de soporte para una tienda en línea, impulsado por un **agente LLM** que consulta datos reales,
> responde políticas con **RAG**, escala a una persona cuando corresponde y **no puede ejecutar acciones
> sensibles sin la confirmación del cliente**.

![CI](https://github.com/<tu-usuario>/soporte-ia/actions/workflows/ci.yml/badge.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-149ECA?logo=react&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

![Demostración del chat](docs/demo.gif)

## En 30 segundos

- **Qué es:** un asistente conversacional full-stack (React + Node + PostgreSQL) con un agente LLM que usa
  *tool calling* para consultar el catálogo y los pedidos del cliente, buscar en una base de conocimiento
  vectorial (RAG) y registrar solicitudes.
- **Lo que lo distingue:** el modelo **propone y el código decide**. Los argumentos de cada herramienta se
  validan, la identidad del cliente nunca la elige el modelo y las acciones con efectos requieren una
  confirmación humana que el modelo no puede saltarse.
- **Cómo se construyó:** de forma incremental, en **9 módulos, cada uno en su rama y su PR**, con CI
  obligatorio, tests sin llamar al LLM y **evaluaciones** que miden el comportamiento del agente.
- **Sin frameworks de agentes:** el loop, los límites y las reglas de decisión están escritos a mano para
  controlar y entender cada paso.

## Qué demuestra este proyecto

| Competencia | Dónde verla |
|---|---|
| **TypeScript / JavaScript** | Tipado estricto de extremo a extremo; uniones discriminadas ([`Message`](server/src/llm/provider.ts)), genéricos ([`Tool<S>`](server/src/agent/tools/types.ts)) y Zod como fuente única de tipos y validación |
| **Node.js** | API Express por capas, [apagado ordenado](server/src/shutdown.ts), [límite de peticiones](server/src/middleware/rate-limit.ts), ESM |
| **React** | [Reducer puro](web/src/chatReducer.ts), [hook `useChat`](web/src/useChat.ts), accesibilidad, tests con Testing Library |
| **SQL y PostgreSQL** | Esquema relacional, `JOIN` y `json_agg`, transacciones, `UPDATE` atómicos, `JSONB`, [migraciones idempotentes](db/migrations/modulo-7.sql), **pgvector** con índice HNSW |
| **APIs de LLM** | [Adaptador de Gemini](server/src/llm/gemini.ts): roles, *system prompt*, temperatura, tokens, tool calling, embeddings, *timeouts* y manejo de cuota |
| **Agentes conversacionales** | [Prompt con orden de decisión](server/src/agent/prompts.ts), [loop con límites](server/src/agent/run.ts), RAG, escalamiento, memoria |
| **Calidad y entrega** | Tests, [evaluaciones del agente](server/src/evals/cases.ts), [CI/CD](.github/workflows/ci.yml), imágenes Docker |

### Si tienes 5 minutos, lee estos cinco archivos

1. [`agent/run.ts`](server/src/agent/run.ts): el loop del agente, sus límites y la regla de derivar a un humano desde el código.
2. [`agent/tools/executor.ts`](server/src/agent/tools/executor.ts): validación de lo que pide el modelo y el patrón *proponer / confirmar*.
3. [`repositories/action.repository.ts`](server/src/repositories/action.repository.ts): confirmación atómica e idempotente con un solo `UPDATE`.
4. [`evals/cases.ts`](server/src/evals/cases.ts): cómo se evalúa el comportamiento de un agente.
5. [`web/src/chatReducer.ts`](web/src/chatReducer.ts): el estado de la interfaz como máquina de estados testeable.

## Arquitectura

**Monolito modular por capas.** Una sola unidad desplegable, con límites claros entre módulos.

```mermaid
flowchart LR
  UI["React + Vite<br/>chat y confirmación"] -->|HTTP JSON| API
  subgraph SRV["API Node + TypeScript"]
    API["Routes<br/>/chat · /actions"] --> SVC["Services"]
    SVC --> AGENT["Agente<br/>loop + herramientas"]
    AGENT --> TOOLS["Herramientas<br/>productos · pedidos · RAG<br/>escalar · crear ticket"]
    TOOLS --> DOM["Services de dominio"]
    SVC --> REPO["Repositories<br/>único lugar con SQL"]
    DOM --> REPO
  end
  AGENT -->|interfaz LLMProvider| LLM["Gemini API"]
  REPO --> PG[("PostgreSQL 16<br/>+ pgvector")]
```

| Capa | Responsabilidad |
|---|---|
| **Routes** | HTTP: recibir, validar con Zod y responder |
| **Services** | Reglas de negocio (aislamiento por cliente, escalamiento, confirmaciones) |
| **Agent** | Prompts, loop de decisión y herramientas |
| **LLM / RAG** | Adaptadores de proveedor, *chunking*, embeddings y recuperación |
| **Repositories** | Único lugar con SQL (siempre parametrizado) |

Las herramientas del agente **reutilizan los mismos services que los endpoints REST**: la regla que protege
un endpoint protege también al agente.

### Flujo destacado: acciones con confirmación humana

```mermaid
sequenceDiagram
  actor C as Cliente
  participant W as Web React
  participant S as API
  participant A as Agente LLM
  participant DB as PostgreSQL
  C->>W: Quiero reclamar por mi pedido 1
  W->>S: POST /chat
  S->>A: historial + herramientas
  A-->>S: pide crear_ticket
  S->>DB: guarda la propuesta
  S-->>W: respuesta + pendingActions
  W-->>C: tarjeta Confirmar o Cancelar
  C->>W: Confirmar
  W->>S: POST /actions/:id/confirm
  S->>DB: UPDATE atómico y crea el ticket
  S-->>W: ticket creado
```

El modelo **solo propone**. El resumen que ve el cliente lo genera el código a partir de los argumentos
(no el modelo), de modo que lo que se confirma es exactamente lo que se ejecuta.

## El agente

```mermaid
flowchart TD
  M["Mensaje del cliente"] --> L{"LLM"}
  L -->|responde con texto| R["Respuesta"]
  L -->|pide herramientas| V["Validar argumentos con Zod"]
  V --> E["Ejecutar con la identidad de la sesión"]
  E --> G{"¿2 fallos o límite de iteraciones?"}
  G -->|no| L
  G -->|sí| H["Derivar a un humano desde el código"]
  H --> F["Respuesta final sin herramientas"]
```

- **Tool calling** con cinco herramientas: `buscar_productos`, `consultar_pedido`,
  `buscar_en_base_conocimiento`, `escalar_a_humano` y `crear_ticket`.
- **RAG agéntico:** el modelo decide *cuándo* buscar y reescribe preguntas ambiguas ("¿y si llegó dañado?")
  como consultas autónomas. Chunking con *overlap*, embeddings con tipo de tarea (documento/consulta),
  similitud coseno en pgvector, umbral calibrado y citas de la fuente.
- **Reglas de decisión** explícitas en el prompt y **garantías en código**: máximo de iteraciones,
  máximo de herramientas por paso e interruptor tras dos fallos que deriva a una persona sin depender del modelo.
- **Memoria** en PostgreSQL con ventana de contexto y auditoría de cada turno (herramientas usadas, fuentes, tokens).

## Patrones de diseño

| Patrón | Dónde | Para qué |
|---|---|---|
| **Adapter** | [`llm/gemini.ts`](server/src/llm/gemini.ts) sobre `LLMProvider` | Aislar el SDK; añadir otro proveedor es implementar una interfaz |
| **Factory** | `createLLMProvider`, `createTools`, `createActionStore` | Construir dependencias a partir de la configuración |
| **Repository** | [`repositories/`](server/src/repositories) | Concentrar el SQL y las consultas parametrizadas |
| **Puertos y adaptadores + inyección de dependencias** | [`services/stores.ts`](server/src/services/stores.ts), repos de Postgres y [stores en memoria](server/src/testing/memory-stores.ts) | Probar la lógica sin base de datos |
| **Test doubles** | [`FakeLLMProvider`](server/src/llm/fake.ts) con guion | CI determinista, sin llamar nunca al LLM |
| **Proponer / confirmar** (*human-in-the-loop*) | [`executor.ts`](server/src/agent/tools/executor.ts), [`action.service.ts`](server/src/services/action.service.ts) | Acciones con efectos solo tras confirmación humana |
| **Interruptor por fallos** (*circuit breaker* simplificado) | [`agent/run.ts`](server/src/agent/run.ts) | Cortar ante errores repetidos y escalar |
| **Idempotencia** | Escalamiento sin duplicados, propuestas deduplicadas, confirmación de un solo uso | Poder reintentar sin efectos dobles |
| **Fuente única de verdad** | Zod valida los argumentos **y** genera el JSON Schema que ve el modelo | Evitar que el esquema y la validación se desincronicen |
| **Reducer / máquina de estados** | [`web/src/chatReducer.ts`](web/src/chatReducer.ts) | Estado de la interfaz predecible y testeable |
| **Ventana deslizante** | [`rate-limit.ts`](server/src/middleware/rate-limit.ts) | Limitar peticiones por cliente |

## Seguridad y fiabilidad

| Riesgo | Medida |
|---|---|
| El modelo inventa datos | Precios, stock y pedidos solo vía herramientas; las [evaluaciones](server/src/evals/cases.ts) lo vigilan |
| El modelo accede a datos de otro cliente | El esquema de las herramientas **no tiene `customerId`**; la identidad sale de la sesión y el SQL filtra por dueño |
| El modelo ejecuta algo sin permiso | `crear_ticket` solo propone; confirmar es un endpoint aparte, atómico, de un solo uso, con vencimiento y ligado al cliente |
| Argumentos maliciosos o inválidos | Validación con Zod; un error interno nunca se filtra al modelo ni al cliente |
| Inyección SQL | Consultas parametrizadas en todos los repositories |
| Inyección de instrucciones | Los resultados de las herramientas se tratan como datos; casos de evaluación específicos |
| XSS por el texto del modelo | Se renderiza como texto, nunca como HTML (con test) |
| Abuso y costos | Límite de peticiones, tope de iteraciones y de herramientas, ventana de historial |
| Pérdida de un turno | Cada turno se guarda en una transacción: si falla, no queda nada y se puede reintentar sin duplicar |
| Despliegue | Imagen multi-etapa, usuario no root, *healthcheck*, apagado ordenado con `SIGTERM` y sin secretos en la imagen |

## Metodología de trabajo

- **Entrega incremental:** 9 módulos, cada uno en su rama (`feat/modulo-N-…`) y su **Pull Request**,
  con *commits* convencionales (`feat:`, `fix:`, `test:`, `chore:`).
- **Cada PR documenta lo aprendido** mediante una [plantilla](.github/pull_request_template.md):
  qué cambia, concepto aprendido, cómo probarlo, observaciones y lista de verificación. El historial de PR
  funciona como un diario técnico del proyecto.
- **Aprendizaje guiado por experimentos:** cada módulo cierra con pruebas que contrastan una hipótesis
  (por ejemplo, el mismo prompt antes y después de añadir herramientas).
- **CI obligatorio** con *branch protection*: `server` (tipos, esquema SQL en un PostgreSQL real, build,
  tests) y `web` (tipos, tests, build). Solo se publican imágenes desde `main` y con el CI en verde.
- **El LLM nunca se llama en CI:** la lógica del agente se prueba con proveedores falsos con guion;
  el comportamiento real se mide aparte con evaluaciones.
- **Esquema versionado:** migraciones idempotentes, aplicables más de una vez.

## Calidad: tests y evaluaciones

- **Más de 100 tests en el servidor** y **35 en el frontend**: funciones puras (chunker, similitud, reducer),
  servicios con *test doubles*, componentes con Testing Library y errores de red simulados.
- **Evaluaciones del agente** ([`server/src/evals`](server/src/evals)): 19 casos, 8 de ellos críticos,
  que miden el **comportamiento** (qué herramienta usó, con qué argumentos, si escaló o propuso algo)
  y no el estilo del texto. Cada caso se repite varias veces por el no determinismo del modelo.
- **Las propias evaluaciones están probadas:** un agente de referencia debe pasarlas todas y un agente
  descuidado que inventa datos debe fallar cada caso crítico; así se evita una comprobación vacía.

## Stack

| Área | Tecnologías |
|---|---|
| **Lenguaje** | TypeScript (estricto), ESM |
| **Backend** | Node.js 22, Express, Zod, `pg` |
| **Base de datos** | PostgreSQL 16, pgvector (HNSW, coseno), JSONB |
| **IA** | Gemini (`@google/genai`): chat, tool calling y embeddings; RAG y agente propios |
| **Frontend** | React 19, Vite, `useReducer`, CSS con modo claro/oscuro |
| **Pruebas** | `node:test` + tsx, Vitest, Testing Library |
| **DevOps** | Docker (multi-etapa), Docker Compose, GitHub Actions, GitHub Container Registry |

## Cómo ejecutarlo

Requisitos: Node 22+, Docker y una clave de la API de Gemini.

```bash
docker compose up -d                       # PostgreSQL + pgvector
cd server && cp .env.example .env          # completa GEMINI_API_KEY y LLM_MODEL
npm install && npm run index:knowledge     # indexa los documentos de conocimiento
npm run dev                                # API en http://localhost:3000
cd ../web && npm install && npm run dev    # interfaz en http://localhost:5173
```

Todo como imágenes: `docker compose --profile app up --build` (interfaz en `http://localhost:8080`).

| Comando (`server/`) | Qué hace |
|---|---|
| `npm test` | Tests unitarios y de las evaluaciones, sin llamar al LLM |
| `npm run eval` | Evalúa el agente con el modelo real (consume cuota) |
| `npm run index:knowledge` | Indexa `knowledge/*.md` en pgvector |

## Decisiones y trade-offs

| Decisión | Alternativa | Por qué |
|---|---|---|
| Express | NestJS | La estructura por capas es la misma; evitar ruido y centrarse en el agente |
| Loop del agente propio | LangChain u otros | Control total de límites y seguridad, y testabilidad |
| pgvector en PostgreSQL | Base vectorial dedicada | Una sola base de datos; suficiente a esta escala |
| Monolito modular | Microservicios | Menos complejidad operativa; agente y RAG son los candidatos naturales a separarse |
| Confirmar fuera del chat | Pedirlo en el prompt | Un prompt se puede ignorar; un endpoint aparte, no |
| RAG como herramienta | Recuperar en cada mensaje | Mejores consultas y menos llamadas inútiles, a costa de una vuelta más al modelo |
| Evaluar comportamiento con reglas | Un LLM como juez | Más barato y reproducible; se pierde matiz en el texto |

## Limitaciones y próximos pasos

Dicho con honestidad:

- La **identidad del cliente es de prueba** (llega en la petición). Falta autenticación real.
- Hoy hay **un solo adaptador de LLM (Gemini)**. La interfaz permite añadir OpenAI o Anthropic,
  pero no están implementados.
- El límite de peticiones vive en la memoria de **un solo proceso**.
- No hay **streaming** de respuestas ni un endpoint para recuperar el historial al recargar la página.
- Las evaluaciones usan expresiones regulares para el texto; el siguiente paso sería un modelo como juez.

## Autor

**Michael Salas** · [LinkedIn](https://www.linkedin.com/in/michael-salas) · michaelsalasalcedo15@gmail.com
