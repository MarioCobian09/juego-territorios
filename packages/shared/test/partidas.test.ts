// Partidas completas con bots (criterio de salida de la Fase 0, roadmap): en cada preset y en
// cada modo, hasta que hay ganador; invariantes revisados tras cada acción aceptada.
import { describe, expect, it } from "vitest";
import type { GameConfig, GameEvent, GameMode, GameState, PlayerId } from "../src/index";
import {
  applyPreset,
  botAction,
  createGame,
  createRng,
  getMap,
  nextActors,
  playGame,
} from "../src/index";
import { configBase } from "./ayudantes";

type Preset = "recommended" | "official-2016";

const PRESETS: Preset[] = ["recommended", "official-2016"];

/** Los cuatro modos (el cuartel general en sus dos variantes) y `turn-limit` de 10 rondas. */
const MODOS: { nombre: string; modo: GameMode }[] = [
  { nombre: "conquista mundial", modo: { type: "world-conquest" } },
  { nombre: "misiones secretas", modo: { type: "secret-missions" } },
  { nombre: "cuartel general", modo: { type: "headquarters", short: false } },
  { nombre: "cuartel general corto", modo: { type: "headquarters", short: true } },
  { nombre: "límite de rondas", modo: { type: "turn-limit", rounds: 10 } },
];

/** Semillas por combinación en `prueba`. */
const SEMILLAS = [1, 2, 3, 4, 5];

/** Razones de victoria posibles en cada modo (la conquista mundial vale en todos). */
const RAZONES: Record<GameMode["type"], string[]> = {
  "world-conquest": ["world-conquest"],
  "secret-missions": ["world-conquest", "mission"],
  headquarters: ["world-conquest", "headquarters"],
  "turn-limit": ["world-conquest", "turn-limit"],
  reinos: ["reinos"],
};

function configDe(mapId: string, preset: Preset, modo: GameMode, jugadores: number): GameConfig {
  return applyPreset(
    configBase({ mapId, mode: modo, maxPlayers: jugadores as GameConfig["maxPlayers"] }),
    preset,
  );
}

/**
 * Invariantes de una partida (foco 3 y criterio de la Tarea 11). `totalCartas` es el mazo
 * completo del mapa (territorios + 2 comodines); se descuentan las retiradas por cuarteles.
 */
function comprobarInvariantes(state: GameState, totalCartas: number): void {
  const resumen = `${state.status}/${state.phase} turno ${state.turn} de ${state.currentPlayer}`;

  // Todo territorio con dueño y al menos 1 ejército desde IN_TURN. Única excepción: el destino
  // de una conquista pendiente, que ya es del atacante y espera MOVE_AFTER_CONQUEST con 0.
  if (state.status === "IN_TURN" || state.status === "GAME_OVER") {
    for (const [t, x] of Object.entries(state.territories)) {
      expect(x.owner, `${t} sin dueño en ${resumen}`).not.toBeNull();
      if (t === state.pendingConquestMove?.to) {
        expect(x.armies, `destino de conquista ${t} en ${resumen}`).toBe(0);
        continue;
      }
      expect(x.armies, `${t} sin ejércitos en ${resumen}`).toBeGreaterThanOrEqual(1);
    }
  }

  // La partida terminada no deja un movimiento de conquista pendiente (foco 4).
  if (state.status === "GAME_OVER") {
    expect(state.pendingConquestMove, `conquista pendiente en ${resumen}`).toBeNull();
  }

  // Conservación del mazo: mazo + manos = total − cartas de cuarteles retiradas.
  if (state.status !== "LOBBY") {
    const retiradas = state.headquarters ? Object.keys(state.headquarters).length : 0;
    const enManos = Object.values(state.hands).flat();
    const ids = [...state.deck, ...enManos].map((c) => c.id);
    expect(ids.length, `cartas en ${resumen}`).toBe(totalCartas - retiradas);
    expect(new Set(ids).size, `cartas repetidas en ${resumen}`).toBe(ids.length);
  }

  // Ningún eliminado con territorios.
  for (const [p, j] of Object.entries(state.players)) {
    if (!j.eliminated) continue;
    const propios = Object.values(state.territories).filter((x) => x.owner === p).length;
    expect(propios, `${p} eliminado con territorios en ${resumen}`).toBe(0);
  }

  // `currentPlayer` nunca neutral ni eliminado.
  const actual = state.currentPlayer;
  if (actual !== null) {
    expect(actual, resumen).not.toBe("neutral");
    expect(
      state.players[actual]?.eliminated,
      `${actual} eliminado es el actual en ${resumen}`,
    ).toBe(false);
  }
}

/**
 * Juega una partida revisando los invariantes tras cada acción y exige un ganador. Devuelve
 * también los tipos de evento vistos y cuántas veces apareció cada uno.
 */
function jugarYComprobar(
  config: GameConfig,
  jugadores: number,
  semilla: number,
  tiempoAgotadoCada?: number | null,
) {
  const mapa = getMap(config.mapId);
  if (!mapa) throw new Error(`mapa desconocido ${config.mapId}`);
  const totalCartas = mapa.territories.length + 2;
  let acciones = 0;
  const eventos = new Map<GameEvent["type"], number>();
  const r = playGame(config, jugadores, semilla, 600, {
    tiempoAgotadoCada,
    alAplicar: (s, evs) => {
      acciones++;
      for (const e of evs) eventos.set(e.type, (eventos.get(e.type) ?? 0) + 1);
      comprobarInvariantes(s, totalCartas);
    },
  });
  expect(r.state.status).toBe("GAME_OVER");
  expect(r.winner).not.toBeNull();
  expect(r.turns).toBeLessThanOrEqual(600);
  expect(RAZONES[config.mode.type]).toContain(r.reason);
  expect(r.state.players[r.winner as PlayerId]?.eliminated).toBe(false);
  expect(acciones).toBeGreaterThan(0);
  return { ...r, eventos };
}

describe("nextActors y botAction", () => {
  it("en LOBBY no actúa nadie; tras START_GAME actúa alguien y el bot elige una acción aceptable", () => {
    const config = configDe("prueba", "recommended", { type: "world-conquest" }, 3);
    const s = createGame(
      config,
      ["p1", "p2", "p3"].map((id) => ({ id, name: id })),
      7,
    );
    expect(nextActors(s)).toEqual([]);
    const r = playGame(config, 3, 7, 0);
    // Con maxTurns 0 se detiene al empezar el turno 1, sin ganador.
    expect(r.winner).toBeNull();
    expect(r.reason).toBeNull();
    expect(r.state.status).toBe("IN_TURN");
    const actores = nextActors(r.state);
    expect(actores).toEqual([r.state.currentPlayer]);
    const a = botAction(r.state, actores[0] as PlayerId, createRng(1));
    expect(a).toBeDefined();
  });

  it("en la colocación simultánea actúan todos los que no confirmaron", () => {
    const config = {
      ...configDe("prueba", "recommended", { type: "world-conquest" }, 4),
      initialPlacement: "simultaneous" as const,
    };
    let visto = false;
    playGame(config, 4, 3, 0, {
      alAplicar: (s) => {
        if (s.status === "SETUP_PLACE" && s.setup && !visto) {
          visto = true;
          expect(nextActors(s)).toEqual(s.turnOrder.filter((p) => !s.setup?.confirmed.includes(p)));
        }
      },
    });
    expect(visto).toBe(true);
  });

  it("con repartir, los bots colocan los refuerzos en varias PLACE y la partida termina", () => {
    const config = configDe("prueba", "recommended", { type: "world-conquest" }, 3);
    let parciales = 0;
    let antes: GameState | null = null;
    const r = playGame(config, 3, 7, 600, {
      tiempoAgotadoCada: null,
      repartir: true,
      alAplicar: (s) => {
        const p = s.currentPlayer;
        const previo =
          p && antes?.status === "IN_TURN" ? antes.players[p]?.armiesToPlace : undefined;
        const ahora = p ? s.players[p]?.armiesToPlace : undefined;
        // Bajó lo que quedaba por colocar sin llegar a 0: se colocó solo una parte.
        if (previo !== undefined && ahora !== undefined && ahora > 0 && ahora < previo) parciales++;
        antes = s;
      },
    });
    expect(r.state.status).toBe("GAME_OVER");
    expect(parciales).toBeGreaterThan(0);
  });

  it("playGame es determinista: misma semilla, mismo resultado", () => {
    const config = configDe("prueba", "official-2016", { type: "secret-missions" }, 4);
    const a = playGame(config, 4, 11);
    const b = playGame(config, 4, 11);
    expect(b).toEqual(a);
  });
});

describe("partidas completas en el mapa prueba", () => {
  for (const preset of PRESETS) {
    for (const { nombre, modo } of MODOS) {
      const dos = modo.type === "world-conquest" || modo.type === "turn-limit";
      for (let jugadores = dos ? 2 : 3; jugadores <= 6; jugadores++) {
        it(`${preset}, ${nombre}, ${jugadores} jugadores: termina con ganador antes de 600 turnos`, () => {
          for (const semilla of SEMILLAS) {
            jugarYComprobar(configDe("prueba", preset, modo, jugadores), jugadores, semilla);
          }
        });
      }
    }
  }
});

describe("opciones de playGame y ramas del bot", () => {
  it("por defecto aplica el tiempo agotado (aparece TURN_TIMED_OUT)", () => {
    const config = configDe("prueba", "recommended", { type: "world-conquest" }, 3);
    const r = jugarYComprobar(config, 3, 1);
    expect(r.eventos.get("TURN_TIMED_OUT") ?? 0).toBeGreaterThan(0);
  });

  const SIN_TIEMPO: { preset: Preset; modo: GameMode; jugadores: number }[] = [
    { preset: "recommended", modo: { type: "world-conquest" }, jugadores: 2 },
    { preset: "official-2016", modo: { type: "world-conquest" }, jugadores: 2 },
    { preset: "recommended", modo: { type: "turn-limit", rounds: 10 }, jugadores: 2 },
    { preset: "official-2016", modo: { type: "secret-missions" }, jugadores: 4 },
    { preset: "recommended", modo: { type: "headquarters", short: false }, jugadores: 5 },
    { preset: "official-2016", modo: { type: "world-conquest" }, jugadores: 6 },
  ];
  for (const { preset, modo, jugadores } of SIN_TIEMPO) {
    it(`con tiempoAgotadoCada null nunca se aplica applyTimeout y termina: ${preset}, ${modo.type}, ${jugadores} jugadores`, () => {
      for (const semilla of SEMILLAS) {
        const r = jugarYComprobar(
          configDe("prueba", preset, modo, jugadores),
          jugadores,
          semilla,
          null,
        );
        expect(r.eventos.has("TURN_TIMED_OUT")).toBe(false);
      }
    });
  }

  it("con allowAutoAttack falso ataca con ATTACK (máximo de dados) y termina", () => {
    for (const preset of PRESETS) {
      for (const jugadores of [2, 4]) {
        const config: GameConfig = {
          ...configDe("prueba", preset, { type: "world-conquest" }, jugadores),
          preset: "custom",
          allowAutoAttack: false,
        };
        for (const semilla of SEMILLAS) {
          // Si el bot eligiera AUTO_ATTACK, el motor lo rechazaría y playGame lanzaría.
          const r = jugarYComprobar(config, jugadores, semilla);
          expect(r.eventos.get("ATTACK_DECLARED") ?? 0).toBeGreaterThan(0);
        }
        // Cada ataque declarado usa el máximo de dados del origen en el estado anterior.
        let anterior: GameState | null = null;
        let ataques = 0;
        playGame(config, jugadores, 1, 600, {
          alAplicar: (s, evs) => {
            for (const e of evs) {
              if (e.type !== "ATTACK_DECLARED" || anterior === null) continue;
              ataques++;
              const origen = anterior.territories[e.from]?.armies ?? 0;
              expect(e.dice).toBe(Math.min(3, origen - 1));
            }
            anterior = s;
          },
        });
        expect(ataques).toBeGreaterThan(0);
      }
    }
  }, 120_000);
});

describe("partidas completas en mapas grandes (conquista mundial, 4 jugadores)", () => {
  for (const mapId of ["mundo", "clasico"]) {
    it(`${mapId}: 3 partidas terminan con ganador antes de 600 turnos`, () => {
      const presets: Preset[] = ["recommended", "official-2016", "recommended"];
      presets.forEach((preset, i) => {
        jugarYComprobar(configDe(mapId, preset, { type: "world-conquest" }, 4), 4, 100 + i);
      });
    }, 120_000);
  }
});
