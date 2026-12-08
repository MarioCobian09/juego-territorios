// Estado de la aplicación: qué pantalla se ve y cuál es la sesión en curso.
import { create } from "zustand";
import { semillaFijada } from "../ayudaAuto";
import {
  crearSesionLocal,
  restaurarSesionLocal,
  type OpcionesSesionLocal,
} from "../sesion/local/SesionLocal";
import type { PlayerId } from "@territorios/shared";
import type { Sesion } from "../sesion/tipos";

export type Pantalla = "inicio" | "preparar" | "partida" | "resultados";

/** Cómo se creó la partida (sin la semilla): sirve para la revancha y para saber quién es bot. */
export type DatosPartida = Omit<OpcionesSesionLocal, "semilla"> & {
  /**
   * Modo remoto: el asiento de este dispositivo (`""` si solo mira). `Partida` lo usa para elegir quién mira
   * y quién decide, y no hay relevo ni bots locales. Ausente en la partida local.
   */
  local?: PlayerId;
};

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
  /** Ayuda de desarrollo (`?auto=1`): pasa a un humano a bot para que la partida siga sola. */
  pasarABot(id: string): void;
  /** Misma configuración y jugadores, partida nueva. */
  revancha(semilla?: number): void;
}

/**
 * Semilla de una partida nueva: aleatoria. Ayuda de desarrollo documentada: con `?auto=1&semilla=N`
 * en la dirección la semilla es N (partidas reproducibles para la prueba de punta a punta).
 */
export const semillaAleatoria = (): number =>
  semillaFijada() ?? Math.floor(Math.random() * 0x100000000);

function pararBots(s: Sesion | null): void {
  (s as { detener?: () => void } | null)?.detener?.();
}

/** Cierra la conexión de una sesión remota (la local no tiene). */
function cerrarRed(s: Sesion | null): void {
  (s as { cerrar?: () => void } | null)?.cerrar?.();
}

export const useApp = create<EstadoApp>((set, get) => ({
  pantalla: "inicio",
  sesion: null,
  partida: null,
  restaurada: false,
  irAInicio() {
    pararBots(get().sesion);
    cerrarRed(get().sesion);
    set({ pantalla: "inicio", sesion: null, partida: null, restaurada: false });
  },
  irAPreparar() {
    set({ pantalla: "preparar" });
  },
  empezar(datos, semilla = semillaAleatoria()) {
    pararBots(get().sesion);
    cerrarRed(get().sesion);
    const sesion = crearSesionLocal({ ...datos, semilla });
    set({ pantalla: "partida", sesion, partida: datos, restaurada: false });
  },
  continuar() {
    try {
      const sesion = restaurarSesionLocal();
      if (!sesion) return false;
      const partida = sesion.opcionesRevancha();
      const id = partida.jugadores[0]?.id;
      // Una vista de prueba: si el estado guardado es incoherente, falla aquí y no en pantalla.
      const terminada = id !== undefined && sesion.vista(id).publico.status === "GAME_OVER";
      for (const j of partida.jugadores) sesion.vista(j.id);
      set({ pantalla: terminada ? "resultados" : "partida", sesion, partida, restaurada: true });
      return true;
    } catch (error) {
      console.error("continuar: el guardado no se pudo cargar", error);
      return false;
    }
  },
  irAResultados() {
    pararBots(get().sesion);
    set({ pantalla: "resultados" });
  },
  pasarABot(id) {
    const { sesion, partida } = get();
    const s = sesion as { volverBot?: (p: string) => void } | null;
    if (!s?.volverBot || !partida) return;
    set({
      partida: {
        ...partida,
        jugadores: partida.jugadores.map((j) => (j.id === id ? { ...j, bot: true } : j)),
      },
    });
    s.volverBot(id);
  },
  revancha(semilla = semillaAleatoria()) {
    const { partida } = get();
    if (!partida) return;
    get().empezar(partida, semilla);
  },
}));
