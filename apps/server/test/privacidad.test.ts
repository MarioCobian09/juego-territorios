// Privacidad (SPEC-ARQ-002 CA-2, SPEC-ARQ-001 CA-4, PRD CA-2): cuatro jugadores con bots y un
// espectador, `secret-missions`, semillas fijas. Tras cada acción se revisa lo que cada cliente
// recibió: ni la mano ni la misión de A llegan a B ni al espectador, el espectador no recibe
// ningún `private`, nadie ve `seed`/`rngState`/`deck` y las colocaciones ocultas de otro jugador
// no aparecen hasta su revelación.
import { describe, expect, it } from "vitest";
import type { GameState, MensajeServidor, PlayerId } from "@territorios/shared";
import { entrar, jugarConBots, montar, accion, clavesPresentes, type Montaje } from "./ayudas";

const CONNS: Record<string, PlayerId> = { c1: "j1", c2: "j2", c3: "j3", c4: "j4" };
const TODOS = [...Object.keys(CONNS), "e1"];
const PROHIBIDAS = new Set(["deck", "seed", "rngState", "hands", "missions", "pendingHqChoices"]);

function crear(semilla: number): Montaje {
  const m = montar({
    semilla,
    // La prueba cubre la colocación oculta (simultánea), que el motor conserva aunque ningún preset la use.
    config: {
      mapId: "mundo",
      mode: { type: "secret-missions" },
      maxPlayers: 6,
      initialPlacement: "simultaneous",
    },
  });
  for (const [c, i] of Object.keys(CONNS).map((c, i) => [c, i] as const)) {
    entrar(m, c, `Jugador${i + 1}`);
  }
  m.salida.conectar("e1");
  m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
  for (const [i, c] of Object.keys(CONNS).entries()) {
    m.nucleo.recibir(c, accion(i + 1, { type: "SET_READY", ready: true }));
  }
  m.nucleo.recibir("c1", accion(99, { type: "START_GAME" }));
  return m;
}

const estadoCompleto = (m: Montaje): GameState => (m.repo.ultimo as { estado: GameState }).estado;

/** Ids que son secreto de cada jugador, acumulados a lo largo de la partida. */
interface Secretos {
  cartas: Map<PlayerId, Set<string>>;
  mision: Map<PlayerId, string>;
}

function recolectar(estado: GameState, s: Secretos): void {
  for (const [p, mano] of Object.entries(estado.hands)) {
    const set = s.cartas.get(p) ?? new Set<string>();
    for (const c of mano) set.add(c.id);
    s.cartas.set(p, set);
  }
  for (const [p, mision] of Object.entries(estado.missions ?? {})) s.mision.set(p, mision.id);
}

/** Comprueba mensajes ajenos contra los secretos de `dueno`; devuelve las filtraciones. */
function filtraciones(
  mensajes: MensajeServidor[],
  dueno: PlayerId,
  receptor: PlayerId | null,
  s: Secretos,
  revelada = false,
): string[] {
  const texto = JSON.stringify(mensajes);
  const halladas: string[] = [];
  // Una carta que el receptor llegó a tener (p. ej. al eliminar a `dueno`) es legítimamente suya.
  const suyas =
    receptor === null ? new Set<string>() : (s.cartas.get(receptor) ?? new Set<string>());
  for (const id of s.cartas.get(dueno) ?? []) {
    if (suyas.has(id)) continue;
    if (texto.includes(JSON.stringify(id))) halladas.push(`carta ${id} de ${dueno}`);
  }
  const mision = s.mision.get(dueno);
  // Si dos jugadores comparten el id de misión no se puede atribuir: se omite.
  const compartida = [...s.mision].filter(([, id]) => id === mision).length > 1;
  // Las misiones se revelan al terminar la partida (GAME_OVER): desde ahí son públicas.
  if (!revelada && mision !== undefined && !compartida && texto.includes(JSON.stringify(mision))) {
    halladas.push(`misión ${mision} de ${dueno}`);
  }
  return halladas;
}

describe.each([7, 1234])("privacidad en una partida de 4 + espectador (semilla %i)", (semilla) => {
  it("tras cada acción, nadie recibe lo privado de otro ni el espectador ningún private", () => {
    const m = crear(semilla);
    const secretos: Secretos = { cartas: new Map(), mision: new Map() };
    const vistos = new Map<string, number>(TODOS.map((c) => [c, 0]));
    let acciones = 0;
    let manosVistas = false;
    let ocultasVistas = false;

    const revisar = (): void => {
      const estado = estadoCompleto(m);
      const terminada = estado.status === "GAME_OVER";
      recolectar(estado, secretos);
      if (Object.values(estado.hands).some((h) => h.length > 0)) manosVistas = true;
      for (const c of TODOS) {
        const todo = m.salida.de(c);
        const nuevos = todo.slice(vistos.get(c) ?? 0);
        vistos.set(c, todo.length);
        for (const mensaje of nuevos) {
          // Nadie recibe seed/rngState/deck ni los mapas de manos y misiones.
          if (mensaje.type === "private") {
            expect(clavesPresentes(mensaje.snapshot, PROHIBIDAS)).toEqual([]);
          } else {
            const prohibidas = new Set([...PROHIBIDAS, "hidden", "setupHidden"]);
            // Única excepción de la spec: GAME_OVER revela las misiones.
            const revela =
              mensaje.type === "events" && mensaje.events.some((e) => e.type === "GAME_OVER");
            if (revela && terminada) prohibidas.delete("missions");
            expect(clavesPresentes(mensaje, prohibidas)).toEqual([]);
          }
        }
        if (c === "e1") {
          expect(nuevos.filter((x) => x.type === "private")).toEqual([]);
        }
        for (const dueno of Object.keys(estado.players)) {
          if (CONNS[c] === dueno) continue;
          expect(
            filtraciones(nuevos, dueno, CONNS[c] ?? null, secretos, terminada),
            `${c} recibió algo de ${dueno}`,
          ).toEqual([]);
        }
      }
      // Colocaciones simultáneas ocultas: cada jugador solo recibe las suyas.
      const hidden = estado.setup?.hidden ?? {};
      for (const [dueno, colocadas] of Object.entries(hidden)) {
        if (Object.keys(colocadas).length === 0) continue;
        ocultasVistas = true;
        for (const [c, yo] of Object.entries(CONNS)) {
          if (yo === dueno) continue;
          const priv = m.salida.ultimo(c, "private");
          expect(priv?.snapshot.setupHidden ?? {}).toEqual(hidden[yo] ?? {});
        }
        expect(m.salida.ultimo("e1", "private")).toBeUndefined();
      }
    };

    revisar();
    for (let i = 0; i < 700; i++) {
      if (jugarConBots(m, CONNS, 1) === 0) break;
      acciones++;
      revisar();
      if (estadoCompleto(m).status === "GAME_OVER") break;
    }

    // Sanidad: la prueba ejercitó lo que dice ejercitar.
    expect(acciones).toBeGreaterThan(300);
    expect(manosVistas).toBe(true);
    expect(ocultasVistas).toBe(true);
    expect(secretos.mision.size).toBe(4);
    expect(estadoCompleto(m).turn).toBeGreaterThan(1);

    // Pasada final sobre todo lo recibido (cubre secretos que el jugador obtuvo después).
    for (const c of TODOS) {
      for (const dueno of Object.keys(CONNS).map((k) => CONNS[k] as PlayerId)) {
        if (CONNS[c] === dueno) continue;
        expect(
          filtraciones(
            m.salida.de(c),
            dueno,
            CONNS[c] ?? null,
            secretos,
            estadoCompleto(m).status === "GAME_OVER",
          ),
          `${c} vs ${dueno}`,
        ).toEqual([]);
      }
    }
    // Cada jugador sí recibió su propia misión.
    for (const [c, yo] of Object.entries(CONNS)) {
      const id = secretos.mision.get(yo) as string;
      expect(JSON.stringify(m.salida.de(c))).toContain(JSON.stringify(id));
    }
    expect(m.salida.tipos("e1")).not.toContain("private");
  });

  it("antes de la revelación, la colocación oculta de A no cambia nada público ni va a B", () => {
    const m = crear(semilla);
    // Hasta que haya colocaciones ocultas.
    let hidden: Record<string, Record<string, number>> = {};
    for (
      let i = 0;
      i < 200 && Object.values(hidden).every((h) => Object.keys(h).length === 0);
      i++
    ) {
      jugarConBots(m, CONNS, 1);
      hidden = estadoCompleto(m).setup?.hidden ?? {};
    }
    const duenos = Object.entries(hidden).filter(([, h]) => Object.keys(h).length > 0);
    expect(duenos.length).toBeGreaterThan(0);
    const [dueno, colocadas] = duenos[0] as [PlayerId, Record<string, number>];
    const publico = m.nucleo.instantanea().estado;
    const completo = estadoCompleto(m);
    for (const [territorio, n] of Object.entries(colocadas)) {
      // El estado público no incluye esos ejércitos mientras estén ocultos.
      expect(publico.territories[territorio]?.armies).toBe(
        completo.territories[territorio]?.armies,
      );
      expect(n).toBeGreaterThan(0);
    }
    const conn = Object.keys(CONNS).find((c) => CONNS[c] === dueno) as string;
    const otro = Object.keys(CONNS).find((c) => CONNS[c] !== dueno) as string;
    expect(m.salida.ultimo(conn, "private")?.snapshot.setupHidden).toEqual(colocadas);
    expect(m.salida.ultimo(otro, "private")?.snapshot.setupHidden).not.toEqual(colocadas);
    expect(JSON.stringify(publico)).not.toContain("setupHidden");
    expect(
      Object.hasOwn(publico as object, "setup")
        ? Object.hasOwn((publico as unknown as { setup: object }).setup ?? {}, "hidden")
        : false,
    ).toBe(false);
  });

  it("cada private llega antes que el events de su misma seq, con el snapshot completo, a cada jugador", () => {
    const m = crear(semilla);
    jugarConBots(m, CONNS, 120);
    for (const [c, yo] of Object.entries(CONNS)) {
      const mensajes = m.salida.de(c);
      let seqPrivado = -1;
      let eventos = 0;
      for (const msg of mensajes) {
        if (msg.type === "private") {
          // Nunca retrocede ni se salta una seq: uno por seq.
          expect(msg.seq).toBeGreaterThanOrEqual(seqPrivado);
          seqPrivado = msg.seq;
        } else if (msg.type === "events") {
          eventos++;
          // Los cambios que no tocan nada privado (nº de espectadores, conexión) no reenvían
          // `private`: su `events` solo exige haber recibido el último `private`.
          const soloPublico = msg.events.every((e) => e.type === "PLAYER_CONNECTION");
          if (soloPublico) expect(seqPrivado).toBeLessThanOrEqual(msg.seq);
          else expect(seqPrivado, `${c}: events ${msg.seq} sin su private`).toBe(msg.seq);
        }
      }
      expect(eventos).toBeGreaterThan(20);
      // El snapshot lleva la mano y la misión propias, aunque esa seq no los cambiara.
      const ultimo = m.salida.ultimo(c, "private");
      expect(ultimo?.seq).toBe(m.nucleo.instantanea().seq);
      expect(ultimo?.snapshot.mission?.id).toBe(estadoCompleto(m).missions?.[yo]?.id);
      expect(ultimo?.snapshot.hand).toEqual(estadoCompleto(m).hands[yo]);
    }
  });
});

describe("privacidad: casos concretos", () => {
  it("una acción que no toca la mano de nadie igualmente reenvía el snapshot a cada jugador", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    m.salida.limpiar();
    m.nucleo.recibir("c1", accion(1, { type: "PICK_COLOR", color: "orange" }));
    const seq = m.nucleo.instantanea().seq;
    for (const c of ["c1", "c2"]) {
      expect(m.salida.ultimo(c, "private")).toMatchObject({ seq, events: [] });
    }
    expect(m.salida.orden.indexOf("enviar:private")).toBeLessThan(
      m.salida.orden.indexOf("difundir:events"),
    );
  });

  it("el que entra recibe sync + private de la seq actual (no duplicado por el events)", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    m.salida.limpiar();
    entrar(m, "c2", "Beto");
    expect(m.salida.tipos("c2")).toEqual(["sync", "private"]);
    expect(m.salida.tipos("c1")).toEqual(["private", "events"]);
  });
});
