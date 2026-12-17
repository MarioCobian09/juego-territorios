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

const FUNDIDO_S = 2;
/** Margen para que un tramo empiece a su hora aunque el equipo vaya justo. */
const MARGEN_S = 0.08;

interface Pista {
  ambiente: Ambiente;
  salida: GainNode;
  viva: boolean;
  fuentes: Set<AudioBufferSourceNode>;
}

let querido: Ambiente | null = null;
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

/** Pone el tramo `i` a la hora `cuando` (o ya) y, en cuanto empieza, prepara el que sigue. */
async function encadenar(m: Motor, p: Pista, i: number, cuando: number): Promise<void> {
  const tramos = TRAMOS[p.ambiente];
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
  fuente.start(inicio);
  // Por el reloj del audio, que se para con la pestaña oculta: no se van acumulando tramos sin sonar.
  const preparar = (): void => {
    if (!p.viva) return;
    const falta = inicio - m.ctx.currentTime;
    if (falta > 0) window.setTimeout(preparar, falta * 1000 + 500);
    else encadenar(m, p, i + 1, inicio + buffer.duration).catch(() => callar(m, p));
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

/** Deja sonando lo que toca: lo querido, o nada si la música está quitada (así tampoco se descarga). */
function aplicar(m: Motor): void {
  const toca = seOye() ? querido : null;
  if (pista?.ambiente === toca) return;
  if (pista) callar(m, pista);
  if (toca === null) return;
  const salida = m.ctx.createGain();
  salida.gain.value = 0;
  salida.gain.setTargetAtTime(1, m.ctx.currentTime, FUNDIDO_S / 4);
  salida.connect(m.musica);
  const p: Pista = { ambiente: toca, salida, viva: true, fuentes: new Set() };
  pista = p;
  encadenar(m, p, 0, 0).catch(() => callar(m, p)); // sin archivo o sin red: silencio
}

let instalada = false;

/** Pide un ambiente. Si aún no hubo un toque, empieza con el primero. Pedir el que ya suena no hace nada. */
export function ponerMusica(ambiente: Ambiente): void {
  if (typeof AudioContext === "undefined") return;
  querido = ambiente;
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
