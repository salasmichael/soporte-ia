import type { ActionView } from "../chatReducer";

interface Props {
  action: ActionView;
  onConfirm: () => void;
  onCancel: () => void;
}

const FINAL_LABEL: Partial<Record<ActionView["status"], string>> = {
  confirmed: "Confirmada",
  cancelled: "Cancelada",
  expired: "No disponible",
  failed: "Con error",
};

export function ActionCard({ action, onConfirm, onCancel }: Props) {
  const open = action.status === "pending" || action.status === "confirming";
  const busy = action.status === "confirming";
  const expires = new Date(action.expiresAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });

  return (
    <section className={`action-card action-${action.status}`} aria-label="Acción pendiente de confirmación">
      <p className="action-title">{open ? "Confirma esta acción" : FINAL_LABEL[action.status]}</p>
      <p className="action-summary">{action.resumen}</p>

      {open && (
        <>
          <div className="action-buttons">
            <button type="button" className="primary" onClick={onConfirm} disabled={busy}>
              {busy ? "Procesando…" : "Confirmar"}
            </button>
            <button type="button" onClick={onCancel} disabled={busy}>
              Cancelar
            </button>
          </div>
          <p className="action-hint">Vence a las {expires}. El asistente no puede confirmarla por ti.</p>
        </>
      )}

      {action.note && (
        <p className="action-note" role="status">
          {action.note}
        </p>
      )}
    </section>
  );
}