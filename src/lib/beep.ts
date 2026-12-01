"use client";

/** Sonido de "pedido nuevo": dos tonos cortos hechos con el navegador (no hay archivos de audio). */
let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  try {
    return localStorage.getItem("ezer_sound") !== "0";
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem("ezer_sound", on ? "1" : "0");
  } catch {
    /* sin almacenamiento */
  }
  if (on) unlockAudio();
}

/** Los navegadores solo dejan sonar después de un toque del usuario. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    /* sin audio */
  }
}

export function beep() {
  if (!soundOn()) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    const t0 = ctx.currentTime;
    [880, 1175].forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + i * 0.22 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.22 + 0.2);
      o.connect(g).connect(ctx!.destination);
      o.start(t0 + i * 0.22);
      o.stop(t0 + i * 0.22 + 0.22);
    });
  } catch {
    /* sin audio */
  }
}

/** ¿El navegador todavía bloquea el sonido? (hasta que la persona toca la pantalla una vez) */
export function audioBlocked(): boolean {
  try {
    ctx ??= new AudioContext();
    return ctx.state !== "running";
  } catch {
    return true;
  }
}
