"use client";

import { useEffect, useRef } from "react";

export interface OrderStreamEvent { kind: string; orderId?: string; number?: number; status?: string }

/** Avisos en vivo del servidor (pedidos nuevos y cambios). Si se corta, se reconecta solo; la página igual se refresca cada cierto tiempo. */
export function useOrderStream(enabled: boolean, onEvent: (e: OrderStreamEvent) => void) {
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    let es: EventSource | null = null;
    let stop = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      es = new EventSource("/api/orders/stream");
      es.onmessage = (m) => {
        try {
          cb.current(JSON.parse(m.data));
        } catch {
          /* aviso ilegible: se ignora */
        }
      };
      es.onerror = () => {
        es?.close();
        if (stop) return;
        // La sesión dura 15 minutos: se renueva antes de volver a conectar.
        fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" })
          .catch(() => undefined)
          .finally(() => {
            if (!stop) retry = setTimeout(open, 4000);
          });
      };
    };
    open();
    return () => {
      stop = true;
      if (retry) clearTimeout(retry);
      es?.close();
    };
  }, [enabled]);
}
