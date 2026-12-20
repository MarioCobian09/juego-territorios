// Gestor de salas del proceso: crea salas de Colyseus con la configuración por defecto y
// resuelve el código (D5) al `roomId` interno, que nunca se comparte por otro medio.
import { createHash, randomBytes } from "node:crypto";
import { matchMaker } from "@colyseus/core";
import { applyPreset, type GameConfig, type GameEvent } from "@territorios/shared";
import { CLAVE_CREACION, NOMBRE_SALA, salasVivas, type OpcionesCreacion } from "../rooms/GameRoom";
import { generarCodigo } from "../rooms/codigo";
import type { PartidaGuardada, Repositorio } from "../persistence/repositorio";
import type { GestorSalas } from "./app";

/**
 * Configuración de una sala nueva: mapa `mundo`, preset recomendado (con el defensor eligiendo sus
 * dados, ADR-0029), conquista mundial,
 * 6 jugadores como máximo y espectadores permitidos. El anfitrión la cambia en el lobby.
 */
export function configuracionPorDefecto(): GameConfig {
  const base = applyPreset(
    {
      preset: "recommended",
      mapId: "mundo",
      maxPlayers: 6,
      mode: { type: "world-conquest" },
      territoryDistribution: "random",
      initialPlacement: "one-by-one",
      defenderDice: "auto-max",
      turnTimerSeconds: null,
      allowAutoAttack: true,
      showOdds: true,
      allowSpectators: true,
      fogOfWar: false,
    },
    "recommended",
  );
  // En línea cada defensor elige sus dados; con menos de 2 humanos pasa a auto-max al empezar
  // (rooms/defensa.ts).
  return { ...base, defenderDice: "defender-chooses" };
}

export class GestorSalasColyseus implements GestorSalas {
  readonly maximo: number;
  readonly #reconnectSeconds: number | undefined;
  readonly #repo: Repositorio | undefined;
  /** Códigos reservados mientras la sala se crea, para que dos peticiones no repitan código. */
  readonly #reservados = new Set<string>();
  /** Recuperaciones de salas pausadas en marcha, para que dos peticiones no creen la misma sala. */
  readonly #recuperando = new Map<string, Promise<void>>();

  constructor(maximo: number, reconnectSeconds?: number, repo?: Repositorio) {
    this.#reconnectSeconds = reconnectSeconds;
    this.#repo = repo;
    this.maximo = maximo;
  }

  total(): number {
    // Una sala en creación está a la vez reservada y viva: se cuenta una sola vez.
    let n = salasVivas.size;
    for (const c of this.#reservados) if (!salasVivas.has(c)) n++;
    return n;
  }

  async crear(): Promise<{ codigo: string }> {
    // Con base de datos, el código tampoco puede repetir el de una partida guardada.
    const descartados = new Set<string>();
    let codigo = generarCodigo((c) => salasVivas.has(c) || this.#reservados.has(c));
    while (this.#repo && (await this.#repo.existeCodigo(codigo))) {
      descartados.add(codigo);
      codigo = generarCodigo(
        (c) => salasVivas.has(c) || this.#reservados.has(c) || descartados.has(c),
      );
    }
    this.#reservados.add(codigo);
    try {
      const opciones: OpcionesCreacion = {
        clave: CLAVE_CREACION,
        codigo,
        semilla: randomBytes(4).readUInt32BE(0),
        config: configuracionPorDefecto(),
        ...(this.#repo ? { repo: this.#repo } : {}),
        ...(this.#reconnectSeconds !== undefined
          ? { reconnectSeconds: this.#reconnectSeconds }
          : {}),
      };
      await matchMaker.createRoom(NOMBRE_SALA, opciones);
    } finally {
      this.#reservados.delete(codigo);
    }
    return { codigo };
  }

  /** Eventos públicos (null si no existe, no hay base de datos o está en curso y el token no es de ella). */
  async cronica(codigo: string, token?: string): Promise<GameEvent[] | null> {
    const hash = token ? createHash("sha256").update(token).digest("hex") : undefined;
    return (await this.#repo?.cronica(codigo, hash)) ?? null;
  }

  /** Recrea la sala de una partida guardada (arranque del servidor). */
  async recuperar(p: PartidaGuardada): Promise<void> {
    const opciones: OpcionesCreacion = {
      clave: CLAVE_CREACION,
      codigo: p.codigo,
      semilla: p.juego.seed,
      config: p.juego.config,
      recuperada: p,
      ...(this.#repo ? { repo: this.#repo } : {}),
      ...(this.#reconnectSeconds !== undefined ? { reconnectSeconds: this.#reconnectSeconds } : {}),
    };
    await matchMaker.createRoom(NOMBRE_SALA, opciones);
  }

  /**
   * Una partida en curso que se pausó (30 min sin ningún humano conectado: salió de memoria con su
   * fila intacta) vuelve a la memoria cuando alguien la consulta: `recuperar` la reconstruye y su
   * `reanudar()` deja a los humanos `reconnecting` con el plazo alargado (D10).
   */
  async #reanudarPausada(codigo: string) {
    if (!this.#repo) return undefined;
    let enMarcha = this.#recuperando.get(codigo);
    if (!enMarcha) {
      enMarcha = (async () => {
        const p = await this.#repo?.cargarActiva(codigo);
        if (p && p.estado === "curso" && !salasVivas.has(codigo)) await this.recuperar(p);
      })().finally(() => this.#recuperando.delete(codigo));
      this.#recuperando.set(codigo, enMarcha);
    }
    try {
      await enMarcha;
    } catch (e) {
      console.error(`[sala ${codigo}] no se pudo reanudar la partida pausada`, e);
    }
    return salasVivas.get(codigo);
  }

  /**
   * La sala viva, o (si no está en memoria) lo público de la partida guardada: una terminada
   * responde `fase: "terminada"` con `roomId` vacío (ya no hay sala a la que unirse).
   */
  async consultar(codigo: string) {
    const sala = salasVivas.get(codigo) ?? (await this.#reanudarPausada(codigo));
    if (sala) return { roomId: sala.roomId, ...sala.nucleo.resumen() };
    const g = await this.#repo?.consultarPartida(codigo);
    // Una activa que no está en memoria (no se pudo recuperar) no se puede unir: no existe.
    if (!g || g.estado === "lobby" || g.estado === "curso") return null;
    return {
      roomId: "",
      fase: "terminada",
      jugadores: g.jugadores,
      maxPlayers: g.maxPlayers,
      admiteEspectadores: g.admiteEspectadores,
    } as const;
  }
}
