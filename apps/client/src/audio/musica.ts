// Música por ambientes (ADR-0038): cada uno son tramos cortos (`public/audio/<ambiente>-NN.ogg`) que
// suenan en orden, enlazados con el reloj del audio para que no se note la unión, y vuelven a empezar.
// Al cambiar de ambiente se funden. Solo hay en memoria el tramo que suena y el siguiente.
import type { Ambiente } from "./ambiente";
import { alDespertar, despertarAudio, motorActivo, type Motor } from "./motor";
import { alCambiarAudio, preferenciasAudio } from "./preferencias";

const serie = (nombre: string, n: number): string[] =>
  Array.from({ length: n }, (_, i) => `/audio/${nombre}-${String(i + 1).padStart(2, "0")}.ogg`);

export const TRAMOS: Record<Ambiente, readonly string[]> = {
  menu: ["/audio/menu.ogg"],
  normal: serie("normal", 10),
  ganando: serie("ganando", 6),
  perdiendo: serie("perdiendo", 5),
};

/** Los del modo Reinos (ADR-0051): los toca `scripts/musica`, en AAC, que lo leen todos los navegadores. */
const antigua = (nombre: string, n: number): string[] =>
  serie(`reinos-${nombre}`, n).map((x) => x.replace(".ogg", ".aac"));
const ANTIGUOS: Record<Ambiente, readonly string[]> = {
  menu: TRAMOS.menu,
  normal: antigua("normal", 4),
  ganando: antigua("ganando", 2),
  perdiendo: antigua("perdiendo", 2),
};

const FUNDIDO_S = 2;
/** Vueltas que da cada tramo antes de pasar a otro, aunque cambie quién va ganando (ADR-0051). */
export const VUELTAS = 2;
/** Margen para que un tramo empiece a su hora aunque el equipo vaya justo. */
const MARGEN_S = 0.08;

/** Con qué aire suena: el de siempre o, en Reinos, el antiguo. */
export type Estilo = "moderna" | "antigua";
interface Pedido {
  ambiente: Ambiente;
  estilo: Estilo;
}

interface Pista extends Pedido {
  salida: GainNode;
  viva: boolean;
  fuentes: Set<AudioBufferSourceNode>;
}

let querido: Pedido | null = null;
let pista: Pista | null = null;

/** Los iPhone con iOS antiguo no abren OGG: se decodifica aparte, y solo entonces se descarga con qué. */
async function decodificar(m: Motor, datos: ArrayBuffer): Promise<AudioBuffer> {
  const copia = datos.slice(0); // decodeAudioData se queda con los datos
  try {
    return await m.ctx.decodeAudioData(datos);
  } catch {
    const { OggVorbisDecoder } = await import("@wasm-audio-decoders/ogg-vorbis");
    const d = new OggVorbisDecoder();
    await d.ready;
    try {
      const r = await d.decodeFile(new Uint8Array(copia));
      const b = m.ctx.createBuffer(r.channelData.length, r.samplesDecoded, r.sampleRate);
      r.channelData.forEach((c, i) => b.getChannelData(i).set(c));
      return b;
    } finally {
      d.free();
    }
  }
}

async function cargar(m: Motor, url: string): Promise<AudioBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return decodificar(m, await r.arrayBuffer());
}

/** Lo que tarda como mucho en llegar el tramo siguiente. */
const ANTES_S = 8;

/** Pone el tramo `i` a la hora `cuando` (o ya) y, poco antes de que acabe, prepara el que sigue. */
async function encadenar(m: Motor, p: Pista, i: number, cuando: number): Promise<void> {
  const tramos = p.estilo === "antigua" ? ANTIGUOS[p.ambiente] : TRAMOS[p.ambiente];
  const buffer = await cargar(m, tramos[i % tramos.length] as string);
  if (!p.viva) return;
  const inicio = Math.max(cuando, m.ctx.currentTime + MARGEN_S);
  const fuente = m.ctx.createBufferSource();
  fuente.buffer = buffer;
  fuente.connect(p.salida);
  p.fuentes.add(fuente);
  if (tramos.length === 1) {
    fuente.loop = true;
    fuente.start(inicio);
    return;
  }
  fuente.onended = () => {
    p.fuentes.delete(fuente);
    fuente.disconnect();
  };
  const fin = inicio + VUELTAS * buffer.duration;
  fuente.loop = true;
  fuente.start(inicio);
  fuente.stop(fin);
  // Por el reloj del audio, que se para con la pestaña oculta: no se van acumulando tramos sin sonar.
  const preparar = (): void => {
    if (!p.viva) return;
    const falta = fin - ANTES_S - m.ctx.currentTime;
    if (falta > 0) {
      window.setTimeout(preparar, falta * 1000 + 100);
      return;
    }
    // Es ahora cuando cuenta cómo va la partida: el ambiente nuevo entra al acabar la vuelta.
    const otro = querido !== null && querido.ambiente !== p.ambiente;
    if (querido && otro) p.ambiente = querido.ambiente;
    encadenar(m, p, otro ? 0 : i + 1, fin).catch(() => callar(m, p));
  };
  preparar();
}

function callar(m: Motor, p: Pista): void {
  if (!p.viva) return;
  p.viva = false;
  if (pista === p) pista = null;
  const t = m.ctx.currentTime;
  p.salida.gain.setTargetAtTime(0, t, FUNDIDO_S / 4);
  for (const f of p.fuentes) f.stop(t + FUNDIDO_S);
  window.setTimeout(() => p.salida.disconnect(), FUNDIDO_S * 1000 + 500);
}

const seOye = () => !preferenciasAudio().silencio && preferenciasAudio().musica > 0;

const igual = (a: Pedido, b: Pedido | null): boolean =>
  a.ambiente === b?.ambiente && a.estilo === b.estilo;

const enPartida = (p: Pedido): boolean => p.ambiente !== "menu";

/** Deja sonando lo que toca: lo querido, o nada si la música está quitada (así tampoco se descarga). */
function aplicar(m: Motor): void {
  const toca = seOye() ? querido : null;
  if (pista === null ? toca === null : igual(pista, toca)) return;
  // En plena partida no se corta: lo hará `encadenar` cuando el tramo haya dado sus vueltas.
  if (pista && toca && enPartida(pista) && enPartida(toca) && pista.estilo === toca.estilo) return;
  if (pista) callar(m, pista);
  if (toca === null) return;
  const salida = m.ctx.createGain();
  salida.gain.value = 0;
  salida.gain.setTargetAtTime(1, m.ctx.currentTime, FUNDIDO_S / 4);
  salida.connect(m.musica);
  const p: Pista = { ...toca, salida, viva: true, fuentes: new Set() };
  pista = p;
  encadenar(m, p, 0, 0).catch(() => callar(m, p)); // sin archivo o sin red: silencio
}

let instalada = false;

/** Pide un ambiente. Si aún no hubo un toque, empieza con el primero. Pedir el que ya suena no hace nada. */
export function ponerMusica(ambiente: Ambiente, estilo: Estilo = "moderna"): void {
  if (typeof AudioContext === "undefined") return;
  querido = { ambiente, estilo };
  if (!instalada) {
    instalada = true;
    alDespertar(aplicar);
    alCambiarAudio(() => {
      const m = motorActivo();
      if (m) aplicar(m);
    });
  }
  if (motorActivo()) aplicar(despertarAudio() as Motor);
}
