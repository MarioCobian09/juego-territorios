import { beforeEach, describe, expect, it } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig, GameMode, PlayerColor } from "@territorios/shared";
import { crearEstadoUI } from "../../src/flujo/tipos";
import type { EstadoUI, Paso } from "../../src/flujo/tipos";
import { pasoActual } from "../../src/flujo/paso";
import { reducirUI } from "../../src/flujo/reductor";
import { crearSesionLocal } from "../../src/sesion/local/SesionLocal";
import { crearAzar, elegirEvento } from "./jugador-aleatorio";

const COLORES: PlayerColor[] = ["red", "blue", "green", "yellow", "purple", "orange"];
/** Tope de eventos de interfaz por partida (si se alcanza, la partida no terminó: es un fallo). */
const TOPE_EVENTOS = 40_000;

interface Caso {
  preset: "recommended" | "official-2016";
  modo: GameMode;
  jugadores: number;
  humanos: number;
  semilla: number;
}

interface Resultado {
  terminada: boolean;
  eventos: number;
  rechazos: string[];
  pasosVistos: Set<Paso["tipo"]>;
}

async function jugar(caso: Caso): Promise<Resultado> {
  localStorage.clear();
  const base: GameConfig = {
    preset: caso.preset,
    mapId: "prueba",
    maxPlayers: 6,
    mode: caso.modo,
    territoryDistribution: "random",
    initialPlacement: "simultaneous",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: false,
    fogOfWar: false,
  };
  const sesion = crearSesionLocal({
    mapa: "prueba",
    jugadores: Array.from({ length: caso.jugadores }, (_, i) => ({
      id: `p${i + 1}`,
      nombre: `Jugador ${i + 1}`,
      color: COLORES[i] as PlayerColor,
      bot: i >= caso.humanos,
    })),
    config: applyPreset(base, caso.preset),
    semilla: caso.semilla,
  });
  const azar = crearAzar(caso.semilla * 7 + 1);
  const uis: Record<string, EstadoUI> = {};
  const pasosVistos = new Set<Paso["tipo"]>();
  const rechazos: string[] = [];
  let eventos = 0;

  while (eventos < TOPE_EVENTOS && rechazos.length === 0) {
    await sesion.jugarBots({ sinPausa: true });
    if (sesion.estadoParaGuardar().status === "GAME_OVER") break;
    const decididores = sesion.quienDecide().filter((p) => !sesion.esBot(p));
    if (decididores.length === 0) {
      rechazos.push("atascada: nadie puede decidir");
      break;
    }
    let algunoActuo = false;
    for (const p of decididores) {
      if (sesion.estadoParaGuardar().status === "GAME_OVER") break;
      const vista = sesion.vista(p);
      const ui = uis[p] ?? crearEstadoUI();
      pasosVistos.add(pasoActual(vista, ui).tipo);
      const evento = elegirEvento(vista, ui, azar);
      if (evento === null) continue;
      algunoActuo = true;
      eventos++;
      const r = reducirUI(ui, evento, vista);
      uis[p] = r.ui;
      for (const accion of r.enviar) {
        const res = sesion.enviar(p, accion);
        if (!res.ok) {
          rechazos.push(
            `${p} ${JSON.stringify(accion)} tras ${JSON.stringify(evento)}: ${res.error}`,
          );
          break;
        }
      }
    }
    if (!algunoActuo) {
      rechazos.push("atascada: los humanos no tienen nada que hacer");
      break;
    }
  }
  return {
    terminada: sesion.estadoParaGuardar().status === "GAME_OVER",
    eventos,
    rechazos,
    pasosVistos,
  };
}

const CASOS: Caso[] = [];
{
  let semilla = 1;
  const modos: GameMode[] = [
    { type: "world-conquest" },
    { type: "secret-missions" },
    { type: "headquarters", short: true },
    { type: "turn-limit", rounds: 6 },
  ];
  for (const preset of ["recommended", "official-2016"] as const) {
    for (const modo of modos) {
      for (const jugadores of [2, 3, 4, 6]) {
        if (jugadores === 2 && (modo.type === "secret-missions" || modo.type === "headquarters")) {
          continue;
        }
        // Un humano contra bots, y (en turno limitado) todos humanos.
        CASOS.push({ preset, modo, jugadores, humanos: 1, semilla: semilla++ });
        if (modo.type === "turn-limit" && jugadores <= 4) {
          CASOS.push({ preset, modo, jugadores, humanos: jugadores, semilla: semilla++ });
        }
      }
    }
  }
}

describe("SPEC-ARQ-005 CA-2: jugador de interfaz aleatorio", () => {
  beforeEach(() => localStorage.clear());

  it.each(
    CASOS.map(
      (c) => [`${c.preset} ${c.modo.type} ${c.jugadores}j/${c.humanos}h #${c.semilla}`, c] as const,
    ),
  )(
    "SPEC-ARQ-005 CA-2: toda acción enviada es aceptada y la partida termina (%s)",
    async (_nombre, caso) => {
      const r = await jugar(caso);
      expect(r.rechazos).toEqual([]);
      expect(r.terminada).toBe(true);
      expect(r.eventos).toBeLessThan(TOPE_EVENTOS);
    },
    120_000,
  );

  it("SPEC-ARQ-005 CA-2: entre todas las partidas se recorren todos los pasos", async () => {
    const vistos = new Set<Paso["tipo"]>();
    const muestra = CASOS.filter((_, i) => i % 3 === 0).slice(0, 14);
    for (const caso of muestra) {
      const r = await jugar(caso);
      for (const p of r.pasosVistos) vistos.add(p);
    }
    for (const p of CASOS.filter((c) => c.preset === "official-2016").slice(0, 4)) {
      for (const v of (await jugar(p)).pasosVistos) vistos.add(v);
    }
    const esperados: Paso["tipo"][] = [
      "reclamar",
      "colocar-inicial",
      "inicio-turno",
      "refuerzo",
      "ataque-menu",
      "ataque-origen",
      "ataque-destino",
      "ataque-opciones",
      "defensa",
      "conquista",
      "mover-origen",
      "mover-destino",
      "mover-cantidad",
    ];
    for (const e of esperados) expect([...vistos], `paso ${e}`).toContain(e);
  }, 240_000);
});
