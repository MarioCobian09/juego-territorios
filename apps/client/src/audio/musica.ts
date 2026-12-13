// Música de fondo (ADR-0030). El archivo no va en el repositorio (pesa mucho y su licencia es del
// usuario): si existe `public/audio/musica.mp3` suena en bucle; si no, no pasa nada. Se lee por partes
// (<audio>), sin descargarlo entero, y sigue donde iba al volver a entrar.
import { despertarAudio, motorActivo } from "./motor";

const URL_MUSICA = "/audio/musica.mp3";
const CLAVE = "bastion.musica.segundo";

let audio: HTMLAudioElement | null = null;
let pedida = false;

function preparar(): HTMLAudioElement | null {
  const m = despertarAudio();
  if (!m) return null;
  if (audio) return audio;
  const a = new Audio(URL_MUSICA);
  a.loop = true;
  a.preload = "none";
  // Por el motor y no con `volume`: en iPhone `volume` no tiene efecto.
  m.ctx.createMediaElementSource(a).connect(m.musica);
  a.addEventListener(
    "loadedmetadata",
    () => {
      const s = Number(sessionStorage.getItem(CLAVE));
      if (s > 0 && s < a.duration) a.currentTime = s;
    },
    { once: true },
  );
  let guardado = 0;
  a.addEventListener("timeupdate", () => {
    if (Math.abs(a.currentTime - guardado) < 5) return;
    guardado = a.currentTime;
    sessionStorage.setItem(CLAVE, String(Math.floor(guardado)));
  });
  audio = a;
  return a;
}

function intentar(): void {
  if (!pedida || document.hidden) return;
  void preparar()
    ?.play()
    .catch(() => {}); // sin archivo, o aún sin toque
}

const alTocar = () => {
  if (pedida && (audio === null || audio.paused) && !audio?.error) intentar();
};
const alVer = () => (document.hidden ? audio?.pause() : intentar());

/** Suena mientras se juega; devuelve la función que la detiene. */
export function ponerMusica(): () => void {
  if (typeof AudioContext === "undefined") return () => {};
  pedida = true;
  if (motorActivo()) intentar(); // si aún no hubo toque, empieza con el primero
  window.addEventListener("click", alTocar);
  document.addEventListener("visibilitychange", alVer);
  return () => {
    pedida = false;
    window.removeEventListener("click", alTocar);
    document.removeEventListener("visibilitychange", alVer);
    audio?.pause();
  };
}
