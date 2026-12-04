import { useState } from "react";
import { Chat } from "./components/Chat";

// Clientes de los datos de prueba (db/init.sql). En un sistema real la identidad sale del login.
const CUSTOMERS = [
  { id: undefined, label: "Sin sesión" },
  { id: 1, label: "Ana Gómez" },
  { id: 2, label: "Luis Pérez" },
];

export default function App() {
  const [customerId, setCustomerId] = useState<number | undefined>(1);
  const [run, setRun] = useState(0);

  // Cambiar de cliente o pulsar "Nueva conversación" monta un chat nuevo: estado y conversación desde cero.
  return (
    <main className="app">
      <header>
        <h1>Asistente de soporte</h1>
        <div className="controls">
          <label>
            Cliente (modo de prueba)
            <select
              value={customerId ?? ""}
              onChange={(e) => setCustomerId(e.target.value === "" ? undefined : Number(e.target.value))}
            >
              {CUSTOMERS.map((c) => (
                <option key={c.label} value={c.id ?? ""}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => setRun((n) => n + 1)}>
            Nueva conversación
          </button>
        </div>
      </header>
      <Chat key={`${customerId ?? "anon"}-${run}`} customerId={customerId} />
    </main>
  );
}