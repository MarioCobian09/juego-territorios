// Estado de la aplicación: qué pantalla se ve y cuál es la sesión en curso.
import { create } from "zustand";
import {
  crearSesionLocal,
  restaurarSesionLocal,
  type OpcionesSesionLocal,
} from "../sesion/local/SesionLocal";
import type { Sesion } from "../sesion/tipos";

export type Pantalla = "inicio" | "preparar" | "partida" | "resultados";

/** Cómo se creó la partida (sin la semilla): sirve para la revancha y para saber quién es bot. */
export type DatosPartida = Omit<OpcionesSesionLocal, "semilla">;

export interface EstadoApp {
  pantalla: Pantalla;
  sesion: Sesion | null;
  partida: DatosPartida | null;
  /** La partida viene de «Continuar»: la pantalla avisa una vez de lo que no se guardó. */
  restaurada: boolean;
  irAInicio(): void;
  irAPreparar(): void;
  /** Crea la partida local y pasa a la pantalla de partida. */
  empezar(datos: DatosPartida, semilla?: number): void;
  /** Recupera la partida guardada; false si no hay o no se puede cargar. */
  continuar(): boolean;
  irAResultados(): void;
  /** Misma configuración y jugadores, partida nueva. */
  revancha(semilla?: number): void;
}

export const semillaAleatoria = (): number => Math.floor(Math.random() * 0x100000000);

function pararBots(s: Sesion | null): void {
  (s as { detener?: () => void } | null)?.detener?.();
}

export const useApp = create<EstadoApp>((set, get) => ({
  pantalla: "inicio",
  sesion: null,
  partida: null,
  restaurada: false,
  irAInicio() {
    pararBots(get().sesion);
    set({ pantalla: "inicio", sesion: null, partida: null, restaurada: false });
  },
  irAPreparar() {
    set({ pantalla: "preparar" });
  },
  empezar(datos, semilla = semillaAleatoria()) {
    pararBots(get().sesion);
    const sesion = crearSesionLocal({ ...datos, semilla });
    set({ pantalla: "partida", sesion, partida: datos, restaurada: false });
  },
  continuar() {
    const sesion = restaurarSesionLocal();
    if (!sesion) return false;
    const partida = sesion.opcionesRevancha();
    const id = partida.jugadores[0]?.id;
    const terminada = id !== undefined && sesion.vista(id).publico.status === "GAME_OVER";
    set({ pantalla: terminada ? "resultados" : "partida", sesion, partida, restaurada: true });
    return true;
  },
  irAResultados() {
    pararBots(get().sesion);
    set({ pantalla: "resultados" });
  },
  revancha(semilla = semillaAleatoria()) {
    const { partida } = get();
    if (!partida) return;
    get().empezar(partida, semilla);
  },
}));
