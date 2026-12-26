// La música del modo Reinos (ADR-0051): danzas propias al estilo medieval, compuestas aquí y tocadas por el
// propio navegador (laúd, flauta, viela, bordón y pandero). No hay archivos ni grabaciones de nadie.
import type { Ambiente } from "./ambiente";

/** Como en una estampida: cada frase se dice con final abierto y se repite con final cerrado. */
interface Frase {
  cuerpo: string;
  abierto: string;
  cerrado: string;
}
interface Danza {
  /** Semitonos de cada grado del modo. */
  modo: readonly number[];
  /** Segundos por corchea; el compás es de 6. */
  corchea: number;
  pandero: boolean;
  frases: readonly [Frase, Frase];
}

const DORICO = [0, 2, 3, 5, 7, 9, 10];
const MIXOLIDIO = [0, 2, 4, 5, 7, 9, 10];
const EOLICO = [0, 2, 3, 5, 7, 8, 10];
const COMPAS = 6;
/** Re, la final de todas: así se pasa de una a otra sin chirriar. */
const FINAL_HZ = 293.66;
/** Lo que siguen sonando las cuerdas y la sala tras la última nota (s). */
const COLA_S = 2.5;

// Cada nota es su grado sobre la final (negativos por debajo) y, tras «:», cuántas corcheas dura.
const f = (cuerpo: string, abierto: string, cerrado: string): Frase => ({
  cuerpo,
  abierto,
  cerrado,
});
export const DANZAS: Record<Exclude<Ambiente, "menu">, readonly Danza[]> = {
  normal: [
    {
      ...{ modo: DORICO, corchea: 0.235, pandero: false },
      frases: [
        f("4:2 3 2:2 1 2:2 3 4:3 4:2 5 4 3 2", "1:6", "1:2 -1 0:3"),
        f("7:2 6 5:2 4 5:2 6 4:3 5 4 3 4:2 2", "1:3 4:3", "1 2 -1 0:3"),
      ],
    },
    {
      ...{ modo: DORICO, corchea: 0.22, pandero: false },
      frases: [
        f("0:2 2 4:2 4 5 4 3 4:3 2:2 3 2 1 0", "1:6", "-1:2 1 0:3"),
        f("4 5 6 7:3 6:2 5 4:3 3 4 5 4 3 2", "1:3 3:3", "-1:2 1 0:3"),
      ],
    },
  ],
  ganando: [
    {
      ...{ modo: MIXOLIDIO, corchea: 0.165, pandero: true },
      frases: [
        f("4 4 4 5 4 3 4:2 2 4:3 3 3 3 4 3 2", "3:2 2 1:3", "1:2 -1 0:3"),
        f("7 7 7 8 7 6 7:2 5 4:3 5 6 5 4 3 2", "3:2 2 1:3", "1 2 -1 0:3"),
      ],
    },
    {
      ...{ modo: MIXOLIDIO, corchea: 0.17, pandero: true },
      frases: [
        f("0 1 2 4:2 2 4 5 4 2:3 3 4 3 1 2 3", "4:3 1:3", "1:2 -1 0:3"),
        f("4 5 6 7:2 4 8 7 6 7:3 6 5 4 5 4 3", "4:3 1:3", "2 1 -1 0:3"),
      ],
    },
  ],
  perdiendo: [
    {
      ...{ modo: EOLICO, corchea: 0.34, pandero: false },
      frases: [
        f("0:3 2:2 1 0:3 -1:3 0:2 1 2:3", "1:6", "-1:2 1 0:3"),
        f("4:3 5:2 4 3:3 2:3 3:2 2 1:3", "1:3 4:3", "-1:2 1 0:3"),
      ],
    },
    {
      ...{ modo: EOLICO, corchea: 0.36, pandero: false },
      frases: [
        f("4:3 3:3 2:2 3 1:3 2:2 1 0:3", "1:6", "-1:3 0:3"),
        f("5:3 4:3 3:2 4 2:3 1:2 2 3:3", "4:3 1:3", "2:2 1 0:3"),
      ],
    },
  ],
};

export interface Nota {
  grado: number;
  /** En corcheas desde el principio. */
  en: number;
  dura: number;
}

export function leer(texto: string, desde = 0): Nota[] {
  let en = desde;
  return texto.split(" ").map((x) => {
    const [grado = "0", dura = "1"] = x.split(":");
    const n = { grado: Number(grado), en, dura: Number(dura) };
    en += n.dura;
    return n;
  });
}

/** La melodía entera: cada frase, abierta y cerrada. */
export function melodia(d: Danza): Nota[] {
  const notas: Nota[] = [];
  let en = 0;
  for (const x of d.frases)
    for (const final of [x.abierto, x.cerrado]) {
      notas.push(...leer(`${x.cuerpo} ${final}`, en));
      const u = notas.at(-1) as Nota;
      en = u.en + u.dura;
    }
  return notas;
}

function hz(d: Danza, grado: number, octava = 0): number {
  const n = d.modo.length;
  const semis = (d.modo[((grado % n) + n) % n] as number) + 12 * (Math.floor(grado / n) + octava);
  return FINAL_HZ * 2 ** (semis / 12);
}

/** Cuerda pulsada (Karplus-Strong): un golpe de ruido que da vueltas y se va apagando. */
function cuerda(ctx: BaseAudioContext, tono: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const b = ctx.createBuffer(1, Math.floor(sr * 1.9), sr);
  const x = b.getChannelData(0);
  // El promedio de dos muestras retrasa media: sin contarla, lo agudo desafina.
  const vuelta = sr / tono - 0.5;
  const largo = Math.floor(vuelta);
  const resto = vuelta - largo;
  let suave = 0;
  for (let i = 0; i < largo; i++) {
    suave += (Math.random() * 2 - 1 - suave) * 0.5;
    x[i] = suave;
  }
  const v = (i: number) => (i < 0 ? 0 : (x[i] as number));
  const lee = (i: number) => v(i) * (1 - resto) + v(i - 1) * resto;
  for (let i = largo; i < x.length; i++)
    x[i] = (lee(i - largo) + lee(i - largo - 1)) * 0.5 * 0.9965;
  const fin = Math.floor(sr * 0.1);
  for (let i = 0; i < fin; i++) x[x.length - 1 - i] = v(x.length - 1 - i) * (i / fin);
  return b;
}

/** La sala: piedra, no muy grande. */
function sala(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * 1.8);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c);
    let previo = 0;
    for (let i = 0; i < n; i++) {
      previo += ((Math.random() * 2 - 1) * (1 - i / n) ** 3 - previo) * (0.4 - 0.3 * (i / n));
      x[i] = previo;
    }
  }
  return b;
}

/** Los instrumentos, tocando en `ctx`. */
function conjunto(ctx: BaseAudioContext, salida: AudioNode, eco: AudioNode) {
  const cuerdas = new Map<number, AudioBuffer>();
  const ruido = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const r = ruido.getChannelData(0);
  for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
  const mezclar = (n: AudioNode, lado: number, lejos: number) => {
    const p = ctx.createStereoPanner();
    p.pan.value = lado;
    n.connect(p).connect(salida);
    const e = ctx.createGain();
    e.gain.value = lejos;
    p.connect(e).connect(eco);
  };
  const volumen = (t: number, dura: number, sube: number, vol: number, baja: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + sube);
    g.gain.setValueAtTime(vol, t + Math.max(sube, dura - baja));
    g.gain.linearRampToValueAtTime(0, t + Math.max(sube, dura - baja) + baja);
    return g;
  };
  const filtro = (tipo: BiquadFilterType, frec: number, q = 0.7) => {
    const x = ctx.createBiquadFilter();
    x.type = tipo;
    x.frequency.value = frec;
    x.Q.value = q;
    return x;
  };
  const temblor = (o: OscillatorNode, t: number, dura: number, cents: number) => {
    const lento = ctx.createOscillator();
    lento.frequency.value = 5.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(cents, t + Math.min(0.45, dura));
    lento.connect(g).connect(o.detune);
    lento.start(t);
    lento.stop(t + dura + 0.2);
  };
  return {
    laud(tono: number, t: number, vol: number, lado: number) {
      const b = cuerdas.get(tono) ?? cuerda(ctx, tono);
      cuerdas.set(tono, b);
      const s = ctx.createBufferSource();
      s.buffer = b;
      const g = ctx.createGain();
      g.gain.value = vol;
      s.connect(filtro("lowpass", 3400)).connect(g);
      mezclar(g, lado, 0.35);
      s.start(t);
    },
    flauta(tono: number, t: number, dura: number, vol: number) {
      const g = volumen(t, dura, 0.045, vol, 0.07);
      for (const [n, v] of [
        [1, 1],
        [2, 0.16],
        [3, 0.07],
      ] as const) {
        const o = ctx.createOscillator();
        o.frequency.value = tono * n;
        temblor(o, t, dura, 9);
        const x = ctx.createGain();
        x.gain.value = v;
        o.connect(x).connect(g);
        o.start(t);
        o.stop(t + dura + 0.2);
      }
      const aire = ctx.createBufferSource();
      aire.buffer = ruido;
      aire.loop = true;
      const x = ctx.createGain();
      x.gain.value = 0.1;
      aire
        .connect(filtro("bandpass", tono * 2, 1.2))
        .connect(x)
        .connect(g);
      aire.start(t);
      aire.stop(t + dura + 0.2);
      mezclar(g, 0.2, 0.7);
    },
    viela(tono: number, t: number, dura: number, vol: number, lado = -0.3) {
      const g = volumen(t, dura, 0.12, vol, 0.14);
      const cuerpo = filtro("lowpass", 1500);
      const caja = filtro("peaking", 480, 1.4);
      caja.gain.value = 6;
      for (const cents of [-5, 4]) {
        const o = ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = tono;
        o.detune.value = cents;
        temblor(o, t, dura, 7);
        o.connect(cuerpo);
        o.start(t);
        o.stop(t + dura + 0.3);
      }
      cuerpo.connect(caja).connect(g);
      mezclar(g, lado, 0.6);
    },
    pandero(t: number, fuerte: boolean) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(fuerte ? 130 : 190, t);
      o.frequency.exponentialRampToValueAtTime(fuerte ? 62 : 120, t + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(fuerte ? 0.34 : 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (fuerte ? 0.32 : 0.14));
      o.connect(g);
      o.start(t);
      o.stop(t + 0.35);
      mezclar(g, 0, 0.35);
      const s = ctx.createBufferSource();
      s.buffer = ruido;
      const h = ctx.createGain();
      h.gain.setValueAtTime(fuerte ? 0.05 : 0.035, t);
      h.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
      s.connect(filtro("highpass", 5200)).connect(h);
      s.start(t, 0, 0.12);
      mezclar(h, 0.25, 0.3);
    },
  };
}

export interface Tramo {
  buffer: AudioBuffer;
  /** Cuándo entra el siguiente (s): el resto es la cola, que suena por debajo. */
  dura: number;
}

/** Lo que suena en la vuelta `i` de este ambiente. Cada danza se oye con dos conjuntos distintos. */
export async function componer(ambiente: Ambiente, i: number, sampleRate: number): Promise<Tramo> {
  const danzas = DANZAS[ambiente === "menu" ? "normal" : ambiente];
  const d = danzas[i % danzas.length] as Danza;
  const notas = melodia(d);
  const u = notas.at(-1) as Nota;
  const corcheas = u.en + u.dura;
  const triste = ambiente === "perdiendo";
  /** Las danzas rápidas se tocan dos veces seguidas. */
  const veces = d.corchea < 0.2 ? 2 : 1;
  const dura = corcheas * d.corchea * veces;
  const ctx = new OfflineAudioContext(2, Math.ceil((dura + COLA_S) * sampleRate), sampleRate);
  const salida = ctx.createGain();
  salida.gain.value = 0.8;
  salida.connect(ctx.destination);
  const eco = ctx.createConvolver();
  eco.buffer = sala(ctx);
  const vuelve = ctx.createGain();
  vuelve.gain.value = 0.55;
  eco.connect(vuelve).connect(salida);
  const toca = conjunto(ctx, salida, eco);
  const T = d.corchea;

  for (let vez = 0; vez < veces; vez++) {
    const base = vez * corcheas * T;
    /** Quién lleva la melodía cambia de una vuelta a otra. */
    const deCuerda = (Math.floor(i / danzas.length) + vez) % 2 === 1;
    for (const n of notas) {
      // Un pelo fuera del compás, como a mano.
      const t = base + n.en * T + Math.random() * 0.012;
      const largo = n.dura * T;
      if (triste) toca.viela(hz(d, n.grado), t, largo * 1.02, deCuerda ? 0.06 : 0.085, 0.15);
      else if (deCuerda) toca.laud(hz(d, n.grado), t, 0.62, 0.15);
      else toca.flauta(hz(d, n.grado, 1), t, largo * 0.94, 0.15);
      // En las notas largas, el laúd dobla la melodía.
      if (!deCuerda && n.dura >= 2) toca.laud(hz(d, n.grado), t, 0.24, -0.15);
    }
    for (let c = 0; c * COMPAS < corcheas; c++) {
      const t = base + c * COMPAS * T;
      const fuerte = notas.findLast((n) => n.en <= c * COMPAS) as Nota;
      // Dos acordes huecos, como en la época: el de la final y el del grado de abajo.
      const grado = [1, 3, 6].includes(((fuerte.grado % 7) + 7) % 7) ? -1 : 0;
      const golpes: readonly [number, number, number, number][] = triste
        ? [
            [0, grado, -1, 0.42],
            [3, grado + 4, -1, 0.26],
          ]
        : [
            [0, grado, -1, 0.5],
            [2, grado + 4, -1, 0.24],
            [3, grado, 0, 0.3],
            [5, grado + 4, -1, 0.2],
          ];
      for (const [en, g, octava, vol] of golpes)
        toca.laud(hz(d, g, octava), t + en * T, vol, -0.35);
      toca.viela(hz(d, grado, -1), t, COMPAS * T * 1.04, triste ? 0.05 : 0.026);
      if (triste || deCuerda) toca.viela(hz(d, grado + 4, -1), t, COMPAS * T * 1.04, 0.02, 0.35);
      if (d.pandero) {
        toca.pandero(t, true);
        for (const en of [2, 3, 5]) toca.pandero(t + en * T, false);
      } else if (!triste && deCuerda) {
        toca.pandero(t, true);
        toca.pandero(t + 3 * T, false);
      }
    }
  }
  return { buffer: await ctx.startRendering(), dura };
}
