// Mirada de un jugador (Fase 2, ADR-0027): `snapshotPrivado` + `estadoDeMirada` equivalen al
// estado completo para todo lo que el cliente calcula, y no filtran datos de otros.
import { describe, expect, it } from "vitest";
import type { GameConfig, GameMode, GameState, PlayerId } from "../src/index";
import {
  applyPreset,
  colocacionPendiente,
  estadoDeMirada,
  missionProgress,
  playGame,
  snapshotPrivado,
  suggestAttackDice,
  suggestConquestMove,
  suggestFortifyCount,
  suggestReinforcements,
  suggestTrade,
  toPublicState,
  validActions,
} from "../src/index";
import { configBase } from "./ayudantes";

type Preset = "recommended" | "official-2016";

const SEMILLAS = [11, 22, 33, 44];
const PRESETS: Preset[] = ["recommended", "official-2016"];
const MODOS: GameMode[] = [
  { type: "world-conquest" },
  { type: "secret-missions" },
  { type: "headquarters", short: false },
  { type: "turn-limit", rounds: 4 },
];

function configDe(preset: Preset, modo: GameMode, n: number): GameConfig {
  // «recommended» ya coloca por turnos; estas pruebas lo siguen usando para cubrir también la colocación
  // simultánea, que el motor conserva (ADR-0029).
  const c = applyPreset(
    configBase({ mode: modo, maxPlayers: n as GameConfig["maxPlayers"] }),
    preset,
  );
  return preset === "recommended" ? { ...c, initialPlacement: "simultaneous" } : c;
}

/** Todos los territorios del mapa de prueba (para las sugerencias que reciben uno). */
function ids(s: GameState): PlayerId[] {
  return Object.keys(s.players);
}

/** Compara todo lo que calcula el cliente con la mirada de `p` contra el estado completo. */
function compararMirada(s: GameState, p: PlayerId): void {
  const pub = toPublicState(s);
  const m = estadoDeMirada(pub, snapshotPrivado(s, p), p);
  const donde = `${s.status}/${s.phase} turno ${s.turn} jugador ${p}`;
  expect(validActions(m, p), `validActions ${donde}`).toEqual(validActions(s, p));
  expect(colocacionPendiente(m, p), `colocacionPendiente ${donde}`).toEqual(
    colocacionPendiente(s, p),
  );
  expect(missionProgress(m, p), `missionProgress ${donde}`).toEqual(missionProgress(s, p));
  expect(suggestTrade(m, p), `suggestTrade ${donde}`).toEqual(suggestTrade(s, p));
  expect(suggestReinforcements(m, p), `suggestReinforcements ${donde}`).toEqual(
    suggestReinforcements(s, p),
  );
  expect(suggestConquestMove(m), `suggestConquestMove ${donde}`).toEqual(suggestConquestMove(s));
  for (const t of Object.keys(s.territories)) {
    expect(suggestAttackDice(m, t), `suggestAttackDice ${t} ${donde}`).toEqual(
      suggestAttackDice(s, t),
    );
    expect(suggestFortifyCount(m, t), `suggestFortifyCount ${t} ${donde}`).toEqual(
      suggestFortifyCount(s, t),
    );
  }
  // El estado público que se reconstruye es el mismo que el de partida.
  expect(toPublicState(m).territories).toEqual(pub.territories);
}

describe("equivalencia de la mirada con el estado completo", () => {
  const combos: { semilla: number; preset: Preset; modo: GameMode; n: number }[] = [];
  for (const semilla of SEMILLAS) {
    for (const preset of PRESETS) {
      for (const modo of MODOS) {
        const minimo = modo.type === "world-conquest" || modo.type === "turn-limit" ? 2 : 3;
        for (let n = minimo; n <= 6; n++) combos.push({ semilla, preset, modo, n });
      }
    }
  }

  it.each(combos)(
    "semilla $semilla, $preset, $modo.type, $n jugadores: tras cada acción, para cada jugador",
    ({ semilla, preset, modo, n }) => {
      let pasos = 0;
      const r = playGame(configDe(preset, modo, n), n, semilla, 600, {
        alAplicar: (s) => {
          pasos++;
          for (const p of ids(s)) compararMirada(s, p);
        },
      });
      expect(r.state.status).toBe("GAME_OVER");
      expect(pasos).toBeGreaterThan(0);
    },
    120_000,
  );

  it("la mirada de un espectador (snapshot null) no lanza en ninguna función", () => {
    for (const modo of MODOS) {
      const n = modo.type === "world-conquest" ? 2 : 3;
      playGame(configDe("official-2016", modo, n), n, 5, 600, {
        alAplicar: (s) => {
          const m = estadoDeMirada(toPublicState(s), null, null);
          for (const p of [...ids(s), "espectador", ""]) {
            expect(() => {
              validActions(m, p);
              colocacionPendiente(m, p);
              missionProgress(m, p);
              suggestTrade(m, p);
              suggestReinforcements(m, p);
            }).not.toThrow();
          }
          expect(() => {
            suggestConquestMove(m);
            for (const t of Object.keys(m.territories)) {
              suggestAttackDice(m, t);
              suggestFortifyCount(m, t);
            }
          }).not.toThrow();
          // Sin nada privado
          expect(Object.values(m.hands).every((h) => h.length === 0)).toBe(true);
          expect(m.missions).toBeNull();
          expect(m.pendingHqChoices).toEqual({});
          expect(m.setup).toBeNull();
        },
      });
    }
  });
});

describe("forma de estadoDeMirada", () => {
  it("mazo vacío, semilla 0, rngState en ceros, y mano y misión solo de yo", () => {
    let visto = false;
    playGame(configDe("recommended", { type: "secret-missions" }, 4), 4, 9, 600, {
      alAplicar: (s) => {
        if (s.status !== "IN_TURN" || s.turn < 3 || visto) return;
        if (!Object.values(s.hands).some((h) => h.length > 0)) return;
        visto = true;
        const yo = Object.keys(s.hands).find((p) => (s.hands[p]?.length ?? 0) > 0) as PlayerId;
        const m = estadoDeMirada(toPublicState(s), snapshotPrivado(s, yo), yo);
        expect(m.deck).toEqual([]);
        expect(m.seed).toBe(0);
        expect(m.rngState).toEqual([0, 0, 0, 0]);
        expect(m.hands[yo]).toEqual(s.hands[yo]);
        for (const p of ids(s).filter((x) => x !== yo)) expect(m.hands[p]).toEqual([]);
        expect(Object.keys(m.missions ?? {})).toEqual([yo]);
        expect(m.missions?.[yo]).toEqual(s.missions?.[yo]);
        expect(m.status).toBe(s.status);
        expect(m.turnOrder).toEqual(s.turnOrder);
        for (const p of ids(s)) expect(m.players[p]?.name).toBe(s.players[p]?.name);
        expect(m.players[yo]).toEqual(s.players[yo]);
      },
    });
    expect(visto).toBe(true);
  });

  it("no comparte referencias con el estado público ni con el snapshot", () => {
    let hecho = false;
    playGame(configDe("recommended", { type: "world-conquest" }, 3), 3, 2, 3, {
      alAplicar: (s) => {
        if (hecho || s.status !== "IN_TURN") return;
        hecho = true;
        const pub = toPublicState(s);
        const snap = snapshotPrivado(s, "p1");
        const copiaPub = structuredClone(pub);
        const copiaSnap = structuredClone(snap);
        const m = estadoDeMirada(pub, snap, "p1");
        const t = Object.keys(m.territories)[0] as string;
        (m.territories[t] as { armies: number }).armies = 999;
        m.hands.p1?.push({ id: "x", territory: null, symbol: "wild" });
        expect(pub).toEqual(copiaPub);
        expect(snap).toEqual(copiaSnap);
        // y el snapshot no comparte nada con el estado completo
        snap.hand.push({ id: "y", territory: null, symbol: "wild" });
        expect(s.hands.p1).not.toContainEqual({ id: "y", territory: null, symbol: "wild" });
      },
    });
    expect(hecho).toBe(true);
  });

  it("un jugador desconocido produce un snapshot vacío y no lanza", () => {
    let hecho = false;
    playGame(configDe("recommended", { type: "world-conquest" }, 3), 3, 2, 1, {
      alAplicar: (s) => {
        if (hecho) return;
        hecho = true;
        const snap = snapshotPrivado(s, "nadie");
        expect(snap.hand).toEqual([]);
        expect(snap.mission).toBeNull();
        expect(snap.hqChoice).toBeNull();
        expect(snap.setupHidden).toEqual({});
      },
    });
  });
});

describe("privacidad: lo público y lo privado no filtran datos de otros", () => {
  /** Fragmentos que identifican, en el JSON, los secretos de `otro` frente a `yo`. */
  function secretosDe(s: GameState, otro: PlayerId, yo: PlayerId): string[] {
    const propios = new Set(JSON.stringify(snapshotPrivado(s, yo)).match(/"[^"]+"/g) ?? []);
    const fragmentos: string[] = [];
    for (const c of s.hands[otro] ?? []) fragmentos.push(JSON.stringify(c.id));
    const m = s.missions?.[otro];
    if (m) fragmentos.push(JSON.stringify(m.id));
    for (const c of s.deck) fragmentos.push(JSON.stringify(c.id));
    // Solo cuentan los que no son también legítimamente del propio jugador.
    return fragmentos.filter((f) => !propios.has(f));
  }

  it.each([
    ["recommended", { type: "secret-missions" } as GameMode, 3],
    ["official-2016", { type: "headquarters", short: false } as GameMode, 4],
    ["recommended", { type: "world-conquest" } as GameMode, 2],
    ["official-2016", { type: "secret-missions" } as GameMode, 5],
  ] as const)("%s, %o, %i jugadores: tras cada acción", (preset, modo, n) => {
    let comprobaciones = 0;
    playGame(configDe(preset, modo, n), n, 17, 600, {
      alAplicar: (s) => {
        const pubJson = JSON.stringify(toPublicState(s));
        for (const clave of [
          "deck",
          "seed",
          "rngState",
          "hidden",
          "pendingHqChoices",
          "hands",
          "missions",
          "setup",
        ]) {
          expect(pubJson, `público contiene «${clave}»`).not.toContain(`"${clave}"`);
        }
        // Ninguna carta (ni del mazo ni de las manos) ni misión aparece en lo público.
        expect(pubJson).not.toMatch(/"c-|comodin|"symbol"/);
        for (const yo of ids(s)) {
          const snap = snapshotPrivado(s, yo);
          const snapJson = JSON.stringify(snap);
          for (const clave of [
            "deck",
            "seed",
            "rngState",
            "hidden",
            "pendingHqChoices",
            "hands",
            "missions",
          ]) {
            expect(snapJson, `snapshot de ${yo} contiene «${clave}»`).not.toContain(`"${clave}"`);
          }
          for (const otro of ids(s).filter((x) => x !== yo)) {
            for (const f of secretosDe(s, otro, yo)) {
              expect(pubJson).not.toContain(f);
              expect(snapJson, `snapshot de ${yo} filtra ${f} de ${otro}`).not.toContain(f);
            }
            // Colocaciones ocultas y cuartel de otro
            const ocultasOtro = s.setup?.hidden[otro] ?? {};
            if (Object.keys(ocultasOtro).length > 0 && !(yo in (s.setup?.hidden ?? {}))) {
              expect(snap.setupHidden).toEqual({});
            }
            expect(snap.setupHidden).toEqual(s.setup?.hidden[yo] ?? {});
            expect(snap.hqChoice).toEqual(s.pendingHqChoices[yo] ?? null);
            expect(snap.hand).toEqual(s.hands[yo] ?? []);
            expect(snap.mission).toEqual(s.missions?.[yo] ?? null);
          }
          // El estado reconstruido tampoco contiene lo de otros
          const m = estadoDeMirada(toPublicState(s), snap, yo);
          for (const otro of ids(s).filter((x) => x !== yo)) {
            expect(m.hands[otro]).toEqual([]);
            expect(m.missions?.[otro]).toBeUndefined();
            expect(m.pendingHqChoices[otro]).toBeUndefined();
            expect(m.setup?.hidden[otro]).toBeUndefined();
          }
          comprobaciones++;
        }
      },
    });
    expect(comprobaciones).toBeGreaterThan(0);
  });

  it("hay datos privados reales que filtrar durante la partida (la prueba no es vacía)", () => {
    let manos = 0;
    let misiones = 0;
    let ocultas = 0;
    let cuarteles = 0;
    for (const modo of [
      { type: "secret-missions" },
      { type: "headquarters", short: false },
    ] as GameMode[]) {
      playGame(configDe("recommended", modo, 4), 4, 17, 600, {
        alAplicar: (s) => {
          if (Object.values(s.hands).some((h) => h.length > 0)) manos++;
          if (s.missions) misiones++;
          if (Object.values(s.setup?.hidden ?? {}).some((h) => Object.keys(h).length > 0))
            ocultas++;
          if (Object.keys(s.pendingHqChoices).length > 0) cuarteles++;
        },
      });
    }
    expect(manos).toBeGreaterThan(0);
    expect(misiones).toBeGreaterThan(0);
    expect(ocultas).toBeGreaterThan(0);
    expect(cuarteles).toBeGreaterThan(0);
  });
});
