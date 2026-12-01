"use client";

import { useEffect, useRef } from "react";
import { api } from "./api";

export interface OrderStreamEvent { kind: string; orderId?: string; number?: number; status?: string }

/**
 * Avisos en vivo del servidor (pedidos nuevos y cambios).
 * Si la conexión se corta, vuelve a intentar con esperas cada vez más largas (5 s hasta 1 min)
 * y nunca pide renovar la sesión por su cuenta: eso lo hace el panel cuando una petición normal lo necesita.
 */
export function useOrderStream(enabled: boolean, onEvent: (e: OrderStreamEvent) => void) {
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;
    let es: EventSource | null = null;
    let stop = false;
    let fails = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      if (stop) return;
      es = new EventSource("/api/orders/stream");
      es.onmessage = (m) => {
        fails = 0;
        try {
          cb.current(JSON.parse(m.data));
        } catch {
          /* aviso ilegible: se ignora */
        }
      };
      es.onerror = () => {
        es?.close();
        if (stop) return;
        fails += 1;
        const wait = Math.min(60000, 5000 * 2 ** (fails - 1));
        retry = setTimeout(() => {
          // Una petición normal renueva la sesión (una sola vez, compartida) si hizo falta.
          api("/auth/me").catch(() => undefined).finally(open);
        }, wait);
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
