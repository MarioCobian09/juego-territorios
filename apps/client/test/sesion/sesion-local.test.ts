import { beforeEach, describe, expect, it, vi } from "vitest";
import { botAction, createRng, playGame } from "@territorios/shared";
import type { GameConfig, PlayerColor } from "@territorios/shared";
import { crearSesionLocal, restaurarSesionLocal } from "../../src/sesion/local/SesionLocal";
import { CLAVE_PARTIDA, ESQUEMA_MOTOR, VERSION_GUARDADO } from "../../src/almacen/almacen";

const COLORES: PlayerColor[] = ["red", "blue", "green", "yellow", "purple", "orange"];

function config(cambios: Partial<GameConfig> = {}): GameConfig {
  return {
    preset: "recommended",
    mapId: "prueba",
    maxPlayers: 6,
    mode: { type: "world-conquest" },
    territoryDistribution: "random",
    initialPlacement: "simultaneous",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: false,
    fogOfWar: false,
    ...cambios,
  };
}

function jugadores(n: number, bot: boolean) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    nombre: `Jugador ${i + 1}`,
    color: COLORES[i] as PlayerColor,
    bot,
  }));
}

function crear(
  n: number,
  bot: boolean,
  cambios: Partial<GameConfig> = {},
  semilla = 7,
  mapa = "prueba",
) {
  return crearSesionLocal({ mapa, jugadores: jugadores(n, bot), config: config(cambios), semilla });
}

beforeEach(() => localStorage.clear());

describe("SesionLocal", () => {
  it("Tarea 1 (arrastre): los bots se marcan isBot en el estado público", () => {
    const sesion = crearSesionLocal({
      mapa: "prueba",
      jugadores: [
        { id: "p1", nombre: "Ana", color: "red", bot: false },
        { id: "p2", nombre: "Luis", color: "blue", bot: true },
        { id: "p3", nombre: "Marta", color: "green", bot: true },
      ],
      config: config(),
      semilla: 4,
    });
    const jugadores = sesion.vista("p1").publico.players;
    expect(Object.entries(jugadores).map(([id, p]) => [id, p.isBot])).toEqual([
      ["p1", false],
      ["p2", true],
      ["p3", true],
    ]);
  });

  it("determinismo: 3 bots por la Sesión llegan a GAME_OVER con el mismo ganador que playGame", async () => {
    for (const semilla of [1, 2, 3]) {
      localStorage.clear();
      const sesion = crear(3, true, {}, semilla);
      await sesion.jugarBots({ sinPausa: true });
      const fin = sesion.estadoParaGuardar();
      const ref = playGame(config(), 3, semilla, 600, {
        tiempoAgotadoCada: null,
        repartir: true,
      });
      expect(fin.status).toBe("GAME_OVER");
      expect(ref.state.status).toBe("GAME_OVER");
      expect(fin.lastWinner?.winner).toBe(ref.winner);
      expect(fin.turn).toBe(ref.turns);
    }
  });

  it("la vista de un jugador nunca contiene cartas ni misión de otro", () => {
    const sesion = crear(3, false, { mode: { type: "secret-missions" } }, 11, "clasico");
    const rng = createRng(5);
    for (let paso = 0; paso < 400; paso++) {
      const completo = sesion.estadoParaGuardar();
      if (completo.status === "GAME_OVER") break;
      for (const p of Object.keys(completo.players)) {
        const v = sesion.vista(p);
        expect(v.mano).toEqual(completo.hands[p]);
        expect(v.mision).toEqual(completo.missions?.[p] ?? null);
        const texto = JSON.stringify(v);
        for (const otro of Object.keys(completo.players).filter((x) => x !== p)) {
          const propias = new Set((completo.hands[p] ?? []).map((c) => c.id));
          for (const c of completo.hands[otro] ?? []) {
            if (!propias.has(c.id)) expect(texto).not.toContain(`"${c.id}"`);
          }
          const m = completo.missions?.[otro];
          if (m && m.id !== completo.missions?.[p]?.id) expect(texto).not.toContain(`"${m.id}"`);
        }
        expect(v).not.toHaveProperty("publico.hands");
        expect(v).not.toHaveProperty("publico.missions");
      }
      const actor = sesion.quienDecide()[0] as string;
      const r = sesion.enviar(actor, botAction(completo, actor, rng));
      expect(r.ok).toBe(true);
    }
    expect(sesion.vista("p1").mision).not.toBeNull();
    expect(sesion.vista("p1").progreso).not.toBeNull();
  });

  it("SPEC-UX-001 CA-7 / SPEC-ARQ-005 CA-6: guardar, restaurar y continuar da el mismo estado", async () => {
    const sesion = crear(3, true, {}, 21);
    await sesion.jugarBots({ sinPausa: true, pasos: 120 });
    const restaurada = restaurarSesionLocal();
    expect(restaurada).not.toBeNull();
    expect(restaurada?.estadoParaGuardar()).toEqual(sesion.estadoParaGuardar());
    expect(restaurada?.eventos()).toEqual(sesion.eventos());
    expect(restaurada?.vista("p1").acciones).toEqual(sesion.vista("p1").acciones);
    // Ambas siguen igual: el azar de los bots también se restauró.
    await sesion.jugarBots({ sinPausa: true, pasos: 80 });
    await restaurada?.jugarBots({ sinPausa: true, pasos: 80 });
    expect(restaurada?.estadoParaGuardar()).toEqual(sesion.estadoParaGuardar());
  });

  it("un envío rechazado no cambia el estado, no guarda ni avisa", () => {
    const sesion = crear(3, false);
    const antes = structuredClone(sesion.estadoParaGuardar());
    const guardado = localStorage.getItem(CLAVE_PARTIDA);
    const aviso = vi.fn();
    sesion.suscribir(aviso);
    const r = sesion.enviar("p1", { type: "ATTACK", from: "x", to: "y", dice: 1 });
    expect(r.ok).toBe(false);
    expect(sesion.estadoParaGuardar()).toEqual(antes);
    expect(localStorage.getItem(CLAVE_PARTIDA)).toBe(guardado);
    expect(aviso).not.toHaveBeenCalled();
  });

  it("un envío aceptado guarda, avisa y registra eventos (máximo 50)", () => {
    const sesion = crear(3, false);
    const aviso = vi.fn();
    const baja = sesion.suscribir(aviso);
    const rng = createRng(3);
    const actor = sesion.quienDecide()[0] as string;
    const r = sesion.enviar(actor, botAction(sesion.estadoParaGuardar(), actor, rng));
    expect(r.ok).toBe(true);
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(CLAVE_PARTIDA) as string).version).toBe(
      VERSION_GUARDADO,
    );
    baja();
    for (let i = 0; i < 300; i++) {
      const s = sesion.estadoParaGuardar();
      if (s.status === "GAME_OVER") break;
      const a = sesion.quienDecide()[0] as string;
      sesion.enviar(a, botAction(s, a, rng));
    }
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(sesion.eventos().length).toBeLessThanOrEqual(50);
    expect(sesion.eventos().length).toBeGreaterThan(0);
  });

  it("una versión distinta del guardado devuelve null sin lanzar", () => {
    const sesion = crear(3, true);
    const g = JSON.parse(localStorage.getItem(CLAVE_PARTIDA) as string);
    expect(sesion).toBeDefined();
    localStorage.setItem(CLAVE_PARTIDA, JSON.stringify({ ...g, version: VERSION_GUARDADO + 1 }));
    expect(restaurarSesionLocal()).toBeNull();
    localStorage.setItem(CLAVE_PARTIDA, "{ no es json");
    expect(restaurarSesionLocal()).toBeNull();
    localStorage.clear();
    expect(restaurarSesionLocal()).toBeNull();
  });

  it("quienDecide: todos en la colocación simultánea; los bots no esperan a los humanos pendientes", async () => {
    const sesion = crearSesionLocal({
      mapa: "prueba",
      jugadores: [
        { id: "p1", nombre: "Ana", color: "red", bot: false },
        { id: "p2", nombre: "Bot", color: "blue", bot: true },
        { id: "p3", nombre: "Bot 2", color: "green", bot: true },
      ],
      config: config(),
      semilla: 4,
    });
    expect(sesion.estadoParaGuardar().status).toBe("SETUP_PLACE");
    expect(sesion.quienDecide().sort()).toEqual(["p1", "p2", "p3"]);
    await sesion.jugarBots({ sinPausa: true });
    expect(sesion.quienDecide()).toEqual(["p1"]);
    expect(sesion.vista("p1").ayudas.refuerzos()).not.toBeNull();
  });

  it("las ayudas calculan sobre el estado sin lanzar", async () => {
    const sesion = crear(3, true, {}, 9);
    await sesion.jugarBots({ sinPausa: true, pasos: 60 });
    const s = sesion.estadoParaGuardar();
    const p = s.currentPlayer as string;
    const v = sesion.vista(p);
    const propio = Object.keys(s.territories).find((t) => s.territories[t]?.owner === p) as string;
    expect(v.ayudas.probabilidad(propio, propio)).toBeGreaterThanOrEqual(0);
    expect(v.ayudas.dados(propio)).toSatisfy(
      (d: number | null) => d === null || (d >= 1 && d <= 3),
    );
    expect(v.ayudas.desgloseRefuerzos()?.total).toBeGreaterThanOrEqual(3);
  });
});

describe("SesionLocal: endurecimiento", () => {
  it("un guardado con otro esquema del motor no se carga", () => {
    crear(3, true);
    const g = JSON.parse(localStorage.getItem(CLAVE_PARTIDA) as string);
    expect(g.esquema).toBe(ESQUEMA_MOTOR);
    localStorage.setItem(CLAVE_PARTIDA, JSON.stringify({ ...g, esquema: ESQUEMA_MOTOR + 1 }));
    expect(restaurarSesionLocal()).toBeNull();
    const sinEsquema = { ...g, esquema: undefined };
    localStorage.setItem(CLAVE_PARTIDA, JSON.stringify(sinEsquema));
    expect(restaurarSesionLocal()).toBeNull();
  });

  it("crearSesionLocal rechaza ids repetidos y nombres vacíos", () => {
    const base = jugadores(3, false);
    const hacer = (js: typeof base) =>
      crearSesionLocal({ mapa: "prueba", jugadores: js, config: config(), semilla: 1 });
    expect(() => hacer([base[0]!, { ...base[1]!, id: "p1" }, base[2]!])).toThrow(/ids repetidos/);
    expect(() => hacer([base[0]!, { ...base[1]!, nombre: "   " }, base[2]!])).toThrow(
      /nombre vacío/,
    );
    expect(() => hacer(base)).not.toThrow();
  });

  it("volverBot (ayuda de desarrollo) hace jugar al humano pero no se guarda", async () => {
    const sesion = crear(3, false);
    sesion.volverBot("p1");
    expect(sesion.esBot("p1")).toBe(true);
    sesion.guardar();
    const g = JSON.parse(localStorage.getItem(CLAVE_PARTIDA) as string);
    expect(g.jugadores.every((j: { bot: boolean }) => j.bot === false)).toBe(true);
    expect(restaurarSesionLocal()?.esBot("p1")).toBe(false);
  });

  it("un guardado con la forma equivocada devuelve null sin lanzar", () => {
    const sesion = crear(3, true);
    expect(sesion).toBeDefined();
    const g = JSON.parse(localStorage.getItem(CLAVE_PARTIDA) as string);
    const malos = [
      { version: VERSION_GUARDADO, estado: {} },
      { ...g, rngBots: [] },
      { ...g, rngBots: [1, 2, 3, "x"] },
      { ...g, estado: { ...g.estado, territories: null } },
      { ...g, estado: { ...g.estado, status: 3 } },
      { ...g, config: "no" },
      { ...g, jugadores: [{ id: "p1" }] },
    ];
    for (const malo of malos) {
      localStorage.setItem(CLAVE_PARTIDA, JSON.stringify(malo));
      expect(restaurarSesionLocal()).toBeNull();
    }
    localStorage.setItem(CLAVE_PARTIDA, JSON.stringify(g));
    expect(restaurarSesionLocal()).not.toBeNull();
  });

  it("jugarBots sin pausa cede el hilo y termina la partida", async () => {
    const sesion = crear(3, true, {}, 1);
    let ciclos = 0;
    setTimeout(() => {
      ciclos++;
    }, 0);
    const hechas = await sesion.jugarBots({ sinPausa: true });
    expect(hechas).toBeGreaterThan(25);
    expect(ciclos).toBeGreaterThanOrEqual(1);
    expect(sesion.estadoParaGuardar().status).toBe("GAME_OVER");
  });

  it("jugarBots recalcula el bot tras la pausa: si ya no le toca a un bot, termina sin lanzar", async () => {
    const sesion = crearSesionLocal({
      mapa: "prueba",
      jugadores: [
        { id: "p1", nombre: "Ana", color: "red", bot: false },
        { id: "p2", nombre: "Bot", color: "blue", bot: true },
        { id: "p3", nombre: "Luis", color: "green", bot: false },
      ],
      config: config({ initialPlacement: "one-by-one" }),
      semilla: 5,
    });
    const rng = createRng(9);
    // Se avanza (como si fueran humanos) hasta que le toque colocar al bot.
    for (let i = 0; i < 20 && sesion.estadoParaGuardar().currentPlayer !== "p2"; i++) {
      const actor = sesion.estadoParaGuardar().currentPlayer as string;
      expect(sesion.enviar(actor, botAction(sesion.estadoParaGuardar(), actor, rng)).ok).toBe(true);
    }
    expect(sesion.estadoParaGuardar().currentPlayer).toBe("p2");
    const corriendo = sesion.jugarBots({ pausaMs: 20 });
    // Durante la pausa, la jugada del bot la hace otro: el turno pasa a un humano.
    const s = sesion.estadoParaGuardar();
    expect(sesion.enviar("p2", botAction(s, "p2", rng)).ok).toBe(true);
    expect(sesion.estadoParaGuardar().currentPlayer).not.toBe("p2");
    await expect(corriendo).resolves.toBe(0);
  });

  it("un oyente que lanza no impide avisar a los demás ni deja el envío a medias", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const sesion = crear(3, false);
    const roto = vi.fn(() => {
      throw new Error("oyente roto");
    });
    const bueno = vi.fn();
    sesion.suscribir(roto);
    sesion.suscribir(bueno);
    const actor = sesion.quienDecide()[0] as string;
    const r = sesion.enviar(actor, botAction(sesion.estadoParaGuardar(), actor, createRng(2)));
    expect(r.ok).toBe(true);
    expect(roto).toHaveBeenCalledTimes(1);
    expect(bueno).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
