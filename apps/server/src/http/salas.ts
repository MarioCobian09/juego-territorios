// Gestor de salas del proceso: crea salas de Colyseus con la configuración por defecto y
// resuelve el código (D5) al `roomId` interno, que nunca se comparte por otro medio.
import { randomBytes } from "node:crypto";
import { matchMaker } from "@colyseus/core";
import { applyPreset, type GameConfig } from "@territorios/shared";
import { CLAVE_CREACION, NOMBRE_SALA, salasVivas, type OpcionesCreacion } from "../rooms/GameRoom";
import { generarCodigo } from "../rooms/codigo";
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
  /** Códigos reservados mientras la sala se crea, para que dos peticiones no repitan código. */
  readonly #reservados = new Set<string>();

  constructor(maximo: number, reconnectSeconds?: number) {
    this.#reconnectSeconds = reconnectSeconds;
    this.maximo = maximo;
  }

  total(): number {
    // Una sala en creación está a la vez reservada y viva: se cuenta una sola vez.
    let n = salasVivas.size;
    for (const c of this.#reservados) if (!salasVivas.has(c)) n++;
    return n;
  }

  async crear(): Promise<{ codigo: string }> {
    const codigo = generarCodigo((c) => salasVivas.has(c) || this.#reservados.has(c));
    this.#reservados.add(codigo);
    try {
      const opciones: OpcionesCreacion = {
        clave: CLAVE_CREACION,
        codigo,
        semilla: randomBytes(4).readUInt32BE(0),
        config: configuracionPorDefecto(),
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

  consultar(codigo: string) {
    const sala = salasVivas.get(codigo);
    if (!sala) return null;
    return { roomId: sala.roomId, ...sala.nucleo.resumen() };
  }
}
