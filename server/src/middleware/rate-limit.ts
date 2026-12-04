import type { RequestHandler } from "express";

// Ventana deslizante en memoria. Sirve para UN proceso; con varias instancias
// se necesita un almacén compartido (por ejemplo Redis).
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private max: number,
    private windowMs: number,
    private now: () => number = Date.now
  ) {}

  check(key: string): { allowed: boolean; retryAfterSec: number } {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > t - this.windowMs);

    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + this.windowMs - t) / 1000)) };
    }

    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.sweep(t);
    return { allowed: true, retryAfterSec: 0 };
  }

  private sweep(t: number) {
    for (const [key, list] of this.hits) {
      if (!list.some((ts) => ts > t - this.windowMs)) this.hits.delete(key);
    }
  }
}

// La clave es la IP. En producción sería el id del usuario autenticado.
// (El customerId del body no sirve: el cliente podría cambiarlo para esquivar el límite).
export function rateLimit(limiter: RateLimiter): RequestHandler {
  return (req, res, next) => {
    const { allowed, retryAfterSec } = limiter.check(req.ip ?? "desconocida");
    if (!allowed) {
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({ error: "Demasiadas solicitudes, intenta de nuevo en unos segundos" });
      return;
    }
    next();
  };
}