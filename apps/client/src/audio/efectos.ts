// Efectos de sonido (ADR-0030): todos se sintetizan aquí, sin archivos ni licencias. Estilo: avisos
// futuristas, cortos y suaves; batalla oída desde lejos (explosiones graves, apagadas y con eco).
import { motorActivo, type Motor } from "./motor";

export type Sonido =
  | "boton"
  | "toque"
  | "menuAbrir"
  | "menuCerrar"
  | "tropas"
  | "retirar"
  | "fase"
  | "turno"
  | "turnoAjeno"
  | "aviso"
  | "contador"
  | "suspenso"
  | "dado"
  | "explosion"
  | "explosionLejana"
  | "ganada"
  | "perdida"
  | "conquista"
  | "premio"
  | "eliminado"
  // Dinámicas de mapa (ADR-0046).
  | "bombaLista"
  | "misil"
  | "escudo"
  | "barco"
  | "avion"
  | "fabrica"
  | "victoria"
  | "derrota"
  // Modo Reinos: los mismos avisos con instrumentos de otra época.
  | "cuerno"
  | "tambor"
  | "moneda"
  | "carta"
  | "sello"
  | "espada"
  | "flechas"
  | "catapulta";

interface Nota {
  /** Frecuencia inicial y final (Hz). */
  f: number;
  hasta?: number;
  /** Segundos desde ahora, duración y tiempo de subida. */
  en?: number;
  dura: number;
  sube?: number;
  vol: number;
  onda?: OscillatorType;
  /** Parte que va al eco (0 a 1). */
  eco?: number;
}

/** Un tono con subida corta y caída suave (nunca corta en seco: eso «chasquea»). */
function nota(m: Motor, n: Nota): void {
  const t = m.ctx.currentTime + (n.en ?? 0);
  const osc = m.ctx.createOscillator();
  const g = m.ctx.createGain();
  osc.type = n.onda ?? "sine";
  osc.frequency.setValueAtTime(n.f, t);
  if (n.hasta) osc.frequency.exponentialRampToValueAtTime(n.hasta, t + n.dura);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(n.vol, t + (n.sube ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t + n.dura);
  osc.connect(g);
  salida(m, g, n.eco ?? 0);
  osc.start(t);
  osc.stop(t + n.dura + 0.02);
}

interface Soplo {
  tipo: BiquadFilterType;
  f: number;
  hasta?: number;
  q?: number;
  en?: number;
  dura: number;
  sube?: number;
  vol: number;
  eco?: number;
}

/** Ruido filtrado: pasos, barridos, dados, explosiones. */
function soplo(m: Motor, s: Soplo): void {
  const t = m.ctx.currentTime + (s.en ?? 0);
  const fuente = m.ctx.createBufferSource();
  fuente.buffer = m.ruido;
  const filtro = m.ctx.createBiquadFilter();
  filtro.type = s.tipo;
  filtro.Q.value = s.q ?? 0.8;
  filtro.frequency.setValueAtTime(s.f, t);
  if (s.hasta) filtro.frequency.exponentialRampToValueAtTime(s.hasta, t + s.dura);
  const g = m.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(s.vol, t + (s.sube ?? 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + s.dura);
  fuente.connect(filtro).connect(g);
  salida(m, g, s.eco ?? 0);
  fuente.start(t, Math.random()); // cada vez otro trozo de ruido: no suena repetido
  fuente.stop(t + s.dura + 0.02);
}

function salida(m: Motor, nodo: AudioNode, eco: number): void {
  nodo.connect(m.efectos);
  if (eco <= 0) return;
  const envio = m.ctx.createGain();
  envio.gain.value = eco;
  nodo.connect(envio).connect(m.eco);
}

/**
 * Cañonazo oído desde lejos: el estampido seco, el golpe grave, el rumor que rueda y, después, el mismo
 * golpe devuelto por las montañas (dos rebotes cada vez más apagados). Todo pasa además por el eco.
 */
function explosion(m: Motor, fuerza: number, lejana: boolean): void {
  const tono = 0.85 + Math.random() * 0.3;
  const eco = lejana ? 1 : 0.7;
  // Estampido: muy corto; de lejos llega casi sin agudos.
  soplo(m, {
    tipo: "lowpass",
    f: (lejana ? 1100 : 2600) * tono,
    hasta: 260,
    dura: 0.11,
    sube: 0.003,
    vol: 0.5 * fuerza,
    eco,
  });
  // Golpe en el pecho: dos graves que caen en picada.
  nota(m, { f: 125 * tono, hasta: 30, dura: 0.5, sube: 0.005, vol: 0.6 * fuerza, eco: 0.5 });
  nota(m, {
    f: 70 * tono,
    hasta: 26,
    dura: 0.8,
    sube: 0.015,
    vol: 0.34 * fuerza,
    onda: "triangle",
    eco: 0.5,
  });
  // Rumor que rueda y se va cerrando.
  soplo(m, {
    tipo: "lowpass",
    f: (lejana ? 380 : 620) * tono,
    hasta: 55,
    q: 1.1,
    en: 0.03,
    dura: 1.5,
    sube: 0.05,
    vol: 0.42 * fuerza,
    eco,
  });
  // Rebotes.
  for (const [i, en] of [0.34, 0.68].entries()) {
    const resto = fuerza * (i === 0 ? 0.36 : 0.17);
    soplo(m, {
      tipo: "lowpass",
      f: 300 - i * 90,
      hasta: 60,
      en: en * tono,
      dura: 0.6,
      sube: 0.03,
      vol: 0.6 * resto,
      eco: 1,
    });
    nota(m, { f: 72, hasta: 32, en: en * tono, dura: 0.4, sube: 0.02, vol: 0.5 * resto, eco: 0.8 });
  }
}

/**
 * Tropa que marcha deprisa. Cada paso son varias botas que caen casi a la vez: un golpe sordo y el
 * crujido de la grava, sin ningún tono (con tono sonaba a burbujas).
 */
function marcha(m: Motor, pasos: number): void {
  for (let i = 0; i < pasos; i++) {
    const en = i * 0.125;
    const fuerte = i % 2 === 0 ? 1 : 0.78;
    soplo(m, { tipo: "lowpass", f: 260, hasta: 90, en, dura: 0.1, vol: 1.7 * fuerte, eco: 0.12 });
    for (let bota = 0; bota < 4; bota++) {
      soplo(m, {
        tipo: "bandpass",
        f: 700 + Math.random() * 1100,
        q: 0.9,
        en: en + Math.random() * 0.03,
        dura: 0.035 + Math.random() * 0.03,
        sube: 0.004,
        vol: 0.3 * fuerte,
        eco: 0.15,
      });
    }
  }
}

/** `n`: cuántos (tropas que llegan) o cuánto se ha contado ya (sube el tono del contador). */
const RECETAS: Record<Sonido, (m: Motor, n: number) => void> = {
  // Como pasar una página, muy corto.
  boton: (m) => {
    soplo(m, { tipo: "bandpass", f: 2600, hasta: 4200, q: 1.4, dura: 0.06, vol: 0.07 });
    nota(m, { f: 1250, hasta: 1500, dura: 0.05, vol: 0.035 });
  },
  toque: (m) => {
    nota(m, { f: 620, hasta: 930, dura: 0.1, vol: 0.13, eco: 0.15 });
    nota(m, { f: 1860, en: 0.035, dura: 0.07, vol: 0.035, eco: 0.2 });
  },
  menuAbrir: (m) => {
    nota(m, { f: 330, hasta: 880, dura: 0.2, sube: 0.03, vol: 0.08, onda: "triangle", eco: 0.25 });
    soplo(m, { tipo: "bandpass", f: 900, hasta: 3600, q: 2, dura: 0.2, sube: 0.06, vol: 0.06 });
  },
  menuCerrar: (m) => {
    nota(m, { f: 820, hasta: 320, dura: 0.16, sube: 0.015, vol: 0.07, onda: "triangle", eco: 0.2 });
    soplo(m, { tipo: "bandpass", f: 3000, hasta: 800, q: 2, dura: 0.15, sube: 0.02, vol: 0.05 });
  },
  tropas: (m, n) => marcha(m, Math.min(6, 2 + Math.ceil(n / 3))),
  retirar: (m) => {
    nota(m, { f: 520, hasta: 300, dura: 0.1, vol: 0.09 });
    marcha(m, 1);
  },
  // La tarjeta de fase que se desliza a un lado y encaja.
  fase: (m) => {
    soplo(m, {
      tipo: "bandpass",
      f: 500,
      hasta: 2800,
      q: 1.2,
      dura: 0.32,
      sube: 0.14,
      vol: 0.2,
      eco: 0.2,
    });
    nota(m, { f: 190, hasta: 120, en: 0.26, dura: 0.12, vol: 0.16, onda: "triangle" });
    nota(m, { f: 1320, en: 0.28, dura: 0.12, vol: 0.03, eco: 0.3 });
  },
  turno: (m) => {
    for (const [i, f] of [392, 587, 784].entries())
      nota(m, { f, en: i * 0.09, dura: 0.5, sube: 0.02, vol: 0.1, onda: "triangle", eco: 0.4 });
  },
  turnoAjeno: (m) => {
    nota(m, { f: 392, dura: 0.35, sube: 0.02, vol: 0.06, onda: "triangle", eco: 0.4 });
    nota(m, { f: 494, en: 0.09, dura: 0.4, sube: 0.02, vol: 0.05, onda: "triangle", eco: 0.4 });
  },
  aviso: (m) => {
    nota(m, { f: 988, dura: 0.16, sube: 0.012, vol: 0.08, eco: 0.35 });
    nota(m, { f: 1319, en: 0.1, dura: 0.24, sube: 0.012, vol: 0.07, eco: 0.35 });
  },
  contador: (m, n) => {
    const f = 520 * 2 ** (Math.min(n, 12) / 12);
    nota(m, { f, hasta: f * 1.06, dura: 0.06, vol: 0.06, onda: "triangle", eco: 0.1 });
  },
  // Nos acercamos a la batalla: un rumor grave que crece y se corta antes de los dados.
  suspenso: (m) => {
    nota(m, { f: 55, hasta: 98, dura: 1.25, sube: 1, vol: 0.2, onda: "triangle", eco: 0.4 });
    nota(m, { f: 82, hasta: 147, dura: 1.2, sube: 1, vol: 0.06, onda: "sawtooth", eco: 0.3 });
    soplo(m, { tipo: "bandpass", f: 180, hasta: 1300, q: 1.6, dura: 1.2, sube: 1, vol: 0.1 });
  },
  dado: (m, n) => {
    const v = 1 / Math.max(1, n); // cada bote, más flojo
    const tono = 0.9 + Math.random() * 0.25;
    soplo(m, { tipo: "bandpass", f: 2300 * tono, q: 2.2, dura: 0.045, vol: 0.3 * v });
    nota(m, { f: 290 * tono, hasta: 150, dura: 0.06, vol: 0.16 * v, onda: "triangle", eco: 0.08 });
  },
  explosion: (m) => explosion(m, 0.8, false),
  explosionLejana: (m) => explosion(m, 0.5, true),
  ganada: (m) => {
    for (const [i, f] of [523, 784].entries())
      nota(m, { f, en: i * 0.08, dura: 0.26, vol: 0.08, onda: "triangle", eco: 0.3 });
  },
  perdida: (m) => {
    for (const [i, f] of [392, 277].entries())
      nota(m, {
        f,
        hasta: f * 0.94,
        en: i * 0.1,
        dura: 0.3,
        vol: 0.08,
        onda: "triangle",
        eco: 0.3,
      });
  },
  conquista: (m) => {
    for (const [i, f] of [392, 523, 659, 784].entries())
      nota(m, { f, en: i * 0.075, dura: 0.7, sube: 0.02, vol: 0.085, onda: "triangle", eco: 0.5 });
    nota(m, { f: 98, dura: 0.6, sube: 0.03, vol: 0.14, eco: 0.3 });
  },
  premio: (m) => {
    for (const [i, f] of [659, 880, 1109, 1319, 1760].entries())
      nota(m, { f, en: i * 0.07, dura: 0.6, sube: 0.01, vol: 0.06, eco: 0.6 });
    soplo(m, {
      tipo: "highpass",
      f: 5000,
      hasta: 9000,
      dura: 0.8,
      sube: 0.3,
      vol: 0.025,
      eco: 0.4,
    });
  },
  // Golpe grave con cola: cae un jugador.
  eliminado: (m) => {
    nota(m, { f: 110, hasta: 32, dura: 1.1, sube: 0.006, vol: 0.5, eco: 0.5 });
    nota(m, { f: 98, en: 0.28, dura: 1.2, sube: 0.02, vol: 0.12, onda: "triangle", eco: 0.6 });
  },
  // El arsenal carga una bomba: cierre metálico y un tono que sube.
  bombaLista: (m) => {
    soplo(m, { tipo: "bandpass", f: 1400, q: 4, dura: 0.07, sube: 0.003, vol: 0.4, eco: 0.3 });
    nota(m, { f: 210, hasta: 130, dura: 0.14, vol: 0.2, onda: "triangle", eco: 0.3 });
    nota(m, { f: 330, hasta: 990, en: 0.12, dura: 0.7, sube: 0.3, vol: 0.08, eco: 0.5 });
    nota(m, { f: 1320, en: 0.72, dura: 0.3, vol: 0.05, eco: 0.6 });
  },
  // Despega con un rugido, pasa y cae silbando.
  misil: (m) => {
    soplo(m, { tipo: "lowpass", f: 300, hasta: 1500, dura: 0.7, sube: 0.08, vol: 0.55, eco: 0.4 });
    soplo(m, {
      tipo: "bandpass",
      f: 900,
      hasta: 2600,
      q: 1.4,
      en: 0.15,
      dura: 1,
      sube: 0.3,
      vol: 0.18,
      eco: 0.4,
    });
    nota(m, { f: 1500, hasta: 420, en: 0.55, dura: 0.8, sube: 0.35, vol: 0.05, eco: 0.4 });
  },
  // Plancha de acero que encaja y resuena.
  escudo: (m) => {
    nota(m, { f: 240, hasta: 980, dura: 0.4, sube: 0.2, vol: 0.06, onda: "triangle", eco: 0.4 });
    nota(m, { f: 130, hasta: 58, en: 0.34, dura: 0.3, sube: 0.003, vol: 0.4, eco: 0.3 });
    for (const f of [523, 1170, 1870])
      nota(m, { f, en: 0.34, dura: 0.9, sube: 0.003, vol: 0.045, eco: 0.6 });
  },
  // Bocina de barco, grave y larga, y el agua en la proa.
  barco: (m) => {
    for (const f of [98, 123]) {
      nota(m, { f, dura: 1.1, sube: 0.08, vol: 0.13, onda: "triangle", eco: 0.6 });
      nota(m, { f: f * 2, dura: 1, sube: 0.1, vol: 0.025, onda: "sawtooth", eco: 0.6 });
    }
    soplo(m, { tipo: "lowpass", f: 500, hasta: 900, en: 0.4, dura: 1.6, sube: 0.6, vol: 0.12 });
  },
  // Motores que arrancan, pasan por encima y se alejan.
  avion: (m) => {
    soplo(m, { tipo: "bandpass", f: 260, hasta: 1100, q: 0.9, dura: 0.9, sube: 0.5, vol: 0.4 });
    soplo(m, { tipo: "lowpass", f: 1300, hasta: 240, en: 0.75, dura: 1, sube: 0.1, vol: 0.32 });
    nota(m, { f: 118, hasta: 176, dura: 0.9, sube: 0.4, vol: 0.07, onda: "sawtooth", eco: 0.3 });
    nota(m, { f: 176, hasta: 92, en: 0.8, dura: 0.9, sube: 0.08, vol: 0.06, onda: "sawtooth" });
  },
  // Prensa que cae dos veces y un silbido de vapor.
  fabrica: (m) => {
    for (const en of [0, 0.24]) {
      nota(m, { f: 150, hasta: 70, en, dura: 0.16, sube: 0.003, vol: 0.3, onda: "triangle" });
      nota(m, { f: 1240, en, dura: 0.12, sube: 0.002, vol: 0.05, eco: 0.4 });
    }
    soplo(m, { tipo: "highpass", f: 3200, en: 0.42, dura: 0.45, sube: 0.05, vol: 0.06, eco: 0.3 });
  },
  victoria: (m) => {
    for (const [i, f] of [392, 523, 659, 784, 1047].entries())
      nota(m, { f, en: i * 0.13, dura: 1.3, sube: 0.02, vol: 0.1, onda: "triangle", eco: 0.6 });
    nota(m, { f: 131, en: 0.52, dura: 1.4, sube: 0.05, vol: 0.14, eco: 0.4 });
  },
  derrota: (m) => {
    for (const [i, f] of [392, 330, 262].entries())
      nota(m, { f, en: i * 0.22, dura: 0.9, sube: 0.03, vol: 0.09, onda: "triangle", eco: 0.6 });
  },
  // Cuerno de guerra: dos llamadas, con los armónicos ásperos del metal.
  cuerno: (m) => {
    for (const [f, en, dura] of [
      [147, 0, 0.5],
      [220, 0.42, 0.95],
    ] as const) {
      nota(m, {
        f: f * 0.97,
        hasta: f,
        en,
        dura,
        sube: 0.07,
        vol: 0.13,
        onda: "triangle",
        eco: 0.7,
      });
      nota(m, { f: f * 2, en, dura, sube: 0.1, vol: 0.035, onda: "sawtooth", eco: 0.6 });
      nota(m, { f: f * 3, en, dura: dura * 0.8, sube: 0.12, vol: 0.02, eco: 0.6 });
    }
  },
  tambor: (m, n) => {
    for (let i = 0; i < Math.min(4, n); i++) {
      nota(m, { f: 105, hasta: 48, en: i * 0.19, dura: 0.28, sube: 0.004, vol: 0.4, eco: 0.35 });
      soplo(m, {
        tipo: "lowpass",
        f: 700,
        hasta: 160,
        en: i * 0.19,
        dura: 0.08,
        vol: 0.2,
        eco: 0.2,
      });
    }
  },
  moneda: (m, n) => {
    for (let i = 0; i < Math.min(8, n); i++) {
      const f = 2300 + Math.random() * 900;
      nota(m, { f, en: i * 0.07, dura: 0.16, sube: 0.002, vol: 0.05, eco: 0.25 });
      nota(m, { f: f * 1.51, en: i * 0.07, dura: 0.11, sube: 0.002, vol: 0.03, eco: 0.25 });
    }
  },
  // Pergamino que se da la vuelta y cae sobre la mesa.
  carta: (m) => {
    soplo(m, { tipo: "bandpass", f: 1500, hasta: 3600, q: 0.8, dura: 0.16, sube: 0.05, vol: 0.22 });
    soplo(m, { tipo: "lowpass", f: 900, hasta: 250, en: 0.16, dura: 0.09, vol: 0.3 });
  },
  sello: (m) => {
    nota(m, { f: 150, hasta: 62, dura: 0.17, sube: 0.003, vol: 0.36, eco: 0.15 });
    soplo(m, { tipo: "lowpass", f: 1200, hasta: 200, dura: 0.07, vol: 0.25 });
  },
  // Dos hojas que chocan: golpe seco y un brillo metálico que se apaga.
  espada: (m, n) => {
    for (let i = 0; i < Math.min(3, n); i++) {
      const en = i * 0.13;
      const tono = 0.9 + Math.random() * 0.25;
      soplo(m, { tipo: "highpass", f: 3800, en, dura: 0.05, vol: 0.2, eco: 0.3 });
      for (const f of [1730, 2590, 3910])
        nota(m, { f: f * tono, en, dura: 0.3, sube: 0.002, vol: 0.035, eco: 0.45 });
    }
  },
  flechas: (m, n) => {
    for (let i = 0; i < Math.min(5, n); i++) {
      const en = i * 0.06 + Math.random() * 0.03;
      soplo(m, {
        tipo: "bandpass",
        f: 4200,
        hasta: 1100,
        q: 3,
        en,
        dura: 0.24,
        sube: 0.03,
        vol: 0.2,
      });
      soplo(m, { tipo: "lowpass", f: 900, hasta: 200, en: en + 0.25, dura: 0.05, vol: 0.22 });
    }
  },
  catapulta: (m) => {
    soplo(m, { tipo: "bandpass", f: 420, hasta: 900, q: 5, dura: 0.2, sube: 0.12, vol: 0.4 });
    nota(m, { f: 120, hasta: 60, en: 0.2, dura: 0.16, vol: 0.35 });
    soplo(m, {
      tipo: "bandpass",
      f: 900,
      hasta: 260,
      q: 1,
      en: 0.22,
      dura: 0.5,
      sube: 0.1,
      vol: 0.14,
    });
    nota(m, { f: 90, hasta: 30, en: 0.75, dura: 0.5, sube: 0.004, vol: 0.5, eco: 0.5 });
    soplo(m, { tipo: "lowpass", f: 1800, hasta: 120, en: 0.75, dura: 0.5, vol: 0.4, eco: 0.5 });
  },
};

/** El mismo sonido no se repite antes de estos ms (dos bots a la vez, toques muy seguidos). */
const MINIMO_MS = 35;
/** La marcha dura más que un toque: pulsando rápido «+» no se amontona. */
const MINIMO_PROPIO: Partial<Record<Sonido, number>> = { tropas: 240, explosionLejana: 250 };
const ultimos = new Map<Sonido, number>();

/** Reproduce un efecto; antes del primer toque o sin audio no hace nada. */
export function sonar(sonido: Sonido, n = 1): void {
  const m = motorActivo();
  if (!m) return;
  const ahora = performance.now();
  if (ahora - (ultimos.get(sonido) ?? -Infinity) < (MINIMO_PROPIO[sonido] ?? MINIMO_MS)) return;
  ultimos.set(sonido, ahora);
  try {
    RECETAS[sonido](m, n);
  } catch {
    // el sonido es un adorno: nunca interrumpe el juego
  }
}

/** Ticks de un contador que sube hasta `total` en `ms` (como mucho 12, para que no zumbe). */
export function sonarConteo(total: number, ms: number): () => void {
  const n = Math.min(12, Math.max(0, total));
  const ids = Array.from({ length: n }, (_, i) =>
    window.setTimeout(() => sonar("contador", i + 1), (ms * i) / Math.max(1, n)),
  );
  return () => ids.forEach((id) => window.clearTimeout(id));
}
