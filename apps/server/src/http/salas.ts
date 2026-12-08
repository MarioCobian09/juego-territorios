// Gestor de salas del proceso: crea salas de Colyseus con la configuración por defecto y
// resuelve el código (D5) al `roomId` interno, que nunca se comparte por otro medio.
import { randomBytes } from "node:crypto";
import { matchMaker } from "@colyseus/core";
import { applyPreset, type GameConfig } from "@territorios/shared";
import { CLAVE_CREACION, NOMBRE_SALA, salasVivas, type OpcionesCreacion } from "../rooms/GameRoom";
import { generarCodigo } from "../rooms/codigo";
import type { PartidaGuardada, Repositorio } from "../persistence/repositorio";
import type { GestorSalas } from "./app";

/**
 * Configuración de una sala nueva: mapa `mundo`, preset recomendado, conquista mundial,
 * 6 jugadores como máximo y espectadores permitidos. El anfitrión la cambia en el lobby.
 */
export function configuracionPorDefecto(): GameConfig {
  return applyPreset(
    {
      preset: "recommended",
      mapId: "mundo",
      maxPlayers: 6,
      mode: { type: "world-conquest" },
      territoryDistribution: "random",
      initialPlacement: "simultaneous",
      defenderDice: "auto-max",
      turnTimerSeconds: 120,
      allowAutoAttack: true,
      showOdds: true,
      allowSpectators: true,
      fogOfWar: false,
    },
    "recommended",
  );
}

export class GestorSalasColyseus implements GestorSalas {
  readonly maximo: number;
  readonly #reconnectSeconds: number | undefined;
  readonly #repo: Repositorio | undefined;
  /** Códigos reservados mientras la sala se crea, para que dos peticiones no repitan código. */
  readonly #reservados = new Set<string>();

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
   * La sala viva, o (si no está en memoria) lo público de la partida guardada: una terminada
   * responde `fase: "terminada"` con `roomId` vacío (ya no hay sala a la que unirse).
   */
  async consultar(codigo: string) {
    const sala = salasVivas.get(codigo);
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
