// Motor de audio (ADR-0030): un solo AudioContext con dos buses (efectos y música) y un eco suave
// compartido. El navegador no deja sonar nada hasta el primer toque: ahí se crea y se activa.
import { alCambiarAudio, preferenciasAudio } from "./preferencias";

export interface Motor {
  ctx: AudioContext;
  /** Salida de los efectos. */
  efectos: GainNode;
  /** Envío al eco: lo que entra aquí suena lejano. */
  eco: GainNode;
  musica: GainNode;
  /** Ruido blanco (2 s) para golpes, barridos y explosiones. */
  ruido: AudioBuffer;
}

let motor: Motor | null = null;
let fallido = false;
const esperando = new Set<(m: Motor) => void>();

/** Avisa cuando el motor exista (con el primer toque). */
export function alDespertar(f: (m: Motor) => void): void {
  esperando.add(f);
}

/** Respuesta de un espacio abierto: ruido que se apaga, cada vez más grave. */
function respuestaDeEco(ctx: AudioContext, segundos: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * segundos);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let canal = 0; canal < 2; canal++) {
    const d = b.getChannelData(canal);
    let previo = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const suave = 0.35 * (1 - t) + 0.03; // paso bajo que se cierra con el tiempo
      previo += ((Math.random() * 2 - 1) * (1 - t) ** 2.6 - previo) * suave;
      d[i] = previo;
    }
  }
  return b;
}

function crear(): Motor | null {
  if (typeof AudioContext === "undefined") return null;
  const ctx = new AudioContext();
  const limite = ctx.createDynamicsCompressor(); // varios sonidos a la vez no saturan
  limite.threshold.value = -14;
  limite.ratio.value = 6;
  limite.connect(ctx.destination);
  const efectos = ctx.createGain();
  efectos.connect(limite);
  const musica = ctx.createGain();
  musica.connect(limite);
  const eco = ctx.createGain();
  const reverb = ctx.createConvolver();
  reverb.buffer = respuestaDeEco(ctx, 2.4);
  eco.connect(reverb).connect(efectos);
  const ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = ruido.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return { ctx, efectos, eco, musica, ruido };
}

function ajustarVolumen(): void {
  if (!motor) return;
  const p = preferenciasAudio();
  const t = motor.ctx.currentTime;
  // Cuadrático: el oído percibe el volumen así (la mitad de la barra suena a la mitad).
  motor.efectos.gain.setTargetAtTime(p.silencio ? 0 : p.efectos ** 2 * 1.4, t, 0.03);
  motor.musica.gain.setTargetAtTime(p.silencio ? 0 : p.musica ** 2, t, 0.08);
}

/** El motor si ya está sonando (hubo un toque) y la pestaña se ve; si no, null. */
export function motorActivo(): Motor | null {
  return motor && motor.ctx.state === "running" ? motor : null;
}

/** El motor, creado si hace falta (solo dentro de un gesto del jugador). */
export function despertarAudio(): Motor | null {
  if (!motor && !fallido) {
    try {
      motor = crear();
    } catch {
      motor = null;
    }
    fallido = motor === null;
    if (motor) {
      const p = preferenciasAudio();
      motor.efectos.gain.value = p.silencio ? 0 : p.efectos ** 2 * 1.4;
      motor.musica.gain.value = p.silencio ? 0 : p.musica ** 2;
      for (const f of esperando) f(motor);
    }
  }
  if (motor && motor.ctx.state !== "running") void motor.ctx.resume().catch(() => {});
  return motor;
}

let instalado = false;
/** Activa el audio con el primer toque (y otra vez si el teléfono lo suspendió). Una sola vez. */
export function instalarAudio(): void {
  if (instalado || typeof window === "undefined") return;
  instalado = true;
  const tocar = () => void despertarAudio();
  window.addEventListener("pointerup", tocar, { capture: true, passive: true });
  window.addEventListener("click", tocar, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!motor) return;
    if (document.hidden) void motor.ctx.suspend().catch(() => {});
    else void motor.ctx.resume().catch(() => {});
  });
  alCambiarAudio(ajustarVolumen);
}
