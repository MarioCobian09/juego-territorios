// Persistencia (Fase 2, Tarea 6; SPEC-ARQ-001 CA-3, D10, D14): repositorio SQLite, guardado antes
// de transmitir, reversión si falla, recuperación tras reiniciar y arrastres de la Tarea 5.
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  botAction,
  createRng,
  cuadrosDe,
  estadoDeMirada,
  nextActors,
  snapshotPrivado,
  type Action,
  type GameConfig,
  type GameEvent,
  type GameState,
  type PlayerId,
  type Rng,
  type RngState,
} from "@territorios/shared";
import { abrirBase, migrar } from "../src/persistence/db";
import { recuperarPartidas } from "../src/persistence/recuperar";
import {
  crearRepositorioSqlite,
  repositorioDeSala,
  type PartidaGuardada,
  type Repositorio,
} from "../src/persistence/repositorio";
import { NucleoSala } from "../src/rooms/NucleoSala";
import { GestorSalasColyseus } from "../src/http/salas";
import { inspect } from "node:util";
import { chmodSync, statSync, writeFileSync } from "node:fs";
import type { ConexionId, Instantanea, Motor, RepositorioSala } from "../src/rooms/tipos";
import { SIN_LIMITE, RelojFalso, SalidaEspia, accion, configDePrueba } from "./ayudas";

// --- Infraestructura de las pruebas ---

const temporales: string[] = [];
const abiertos: Repositorio[] = [];

function carpetaTemporal(): string {
  const d = mkdtempSync(join(tmpdir(), "territorios-"));
  temporales.push(d);
  return d;
}

async function repoMemoria(): Promise<Repositorio> {
  const r = await crearRepositorioSqlite(":memory:");
  abiertos.push(r);
  return r;
}

async function repoArchivo(archivo: string): Promise<Repositorio> {
  const r = await crearRepositorioSqlite(`file:${archivo}`);
  abiertos.push(r);
  return r;
}

afterEach(() => {
  for (const r of abiertos.splice(0)) {
    try {
      r.cerrar();
    } catch {
      /* ya cerrado */
    }
  }
  // En Windows libsql suelta el archivo al recoger la basura (no al cerrar): se fuerza si se puede.
  (globalThis as { gc?: () => void }).gc?.();
  for (const d of temporales.splice(0)) {
    try {
      rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    } catch {
      /* queda en la carpeta temporal del sistema; no es un fallo de la prueba */
    }
  }
});

/** Repositorio de sala que recuerda lo último guardado y permite fallar o retener los guardados. */
class RepoControlado implements RepositorioSala {
  ultimo: Instantanea | undefined;
  /** Todo lo guardado, en orden. */
  readonly todos: Instantanea[] = [];
  guardados = 0;
  /** Cuántos guardados siguientes fallan (rechazan). */
  fallar = 0;
  /** Si es `true`, el guardado queda pendiente hasta `soltar()`. */
  retener = false;
  readonly #soltar: (() => void)[] = [];
  borrados = 0;
  constructor(
    private readonly real: RepositorioSala,
    readonly orden: string[] = [],
  ) {}

  guardar(i: Instantanea): Promise<void> {
    this.orden.push(`guardar:${i.seq}`);
    const copia = structuredClone(i);
    if (this.fallar > 0) {
      this.fallar--;
      return Promise.reject(new Error("fallo simulado de la base"));
    }
    const hacer = async (): Promise<void> => {
      await this.real.guardar(copia);
      this.ultimo = copia;
      this.todos.push(copia);
      this.guardados++;
      this.orden.push(`guardado:${copia.seq}`);
    };
    if (!this.retener) return hacer();
    return new Promise((resolver, rechazar) => {
      this.#soltar.push(() => void hacer().then(resolver, rechazar));
    });
  }

  borrar(): Promise<void> {
    this.borrados++;
    return this.real.borrar?.() as Promise<void>;
  }

  /** Cumple el guardado retenido más antiguo. */
  soltar(): void {
    this.#soltar.shift()?.();
  }

  get retenidos(): number {
    return this.#soltar.length;
  }
}

interface Mundo {
  repo: Repositorio;
  id: string;
  reloj: RelojFalso;
  salida: SalidaEspia;
  nucleo: NucleoSala;
  ctl: RepoControlado;
  registros: string[];
  /** Los errores tal como los recibió el registro del núcleo. */
  errores: unknown[];
  /** Estado completo (el último guardado). */
  completo(): GameState;
}

interface OpcionesMundo {
  repo: Repositorio;
  reloj?: RelojFalso;
  config?: Partial<GameConfig>;
  semilla?: number;
  reconnectSeconds?: number;
  motor?: Motor;
  alEliminar?: () => void;
  /** Reconstruye la sala desde esta partida guardada. */
  recuperada?: PartidaGuardada;
  /** Crea la fila (sala nueva); `false` si ya existe. */
  crear?: boolean;
  codigo?: string;
}

async function crearMundo(o: OpcionesMundo): Promise<Mundo> {
  const reloj = o.reloj ?? new RelojFalso();
  const salida = new SalidaEspia();
  const id = o.recuperada?.id ?? `id-${Math.random().toString(36).slice(2)}`;
  const ctl = new RepoControlado(repositorioDeSala(o.repo, id));
  const registros: string[] = [];
  const errores: unknown[] = [];
  const config = o.recuperada?.juego.config ?? configDePrueba(o.config);
  const nucleo = new NucleoSala({
    codigo: o.recuperada?.codigo ?? o.codigo ?? "ABC234",
    config,
    semilla: o.recuperada?.juego.seed ?? o.semilla ?? 42,
    reloj,
    salida,
    repo: ctl,
    limite: SIN_LIMITE,
    registro: (m, e) => {
      registros.push(m);
      errores.push(e);
    },
    ...(o.reconnectSeconds !== undefined ? { reconnectSeconds: o.reconnectSeconds } : {}),
    ...(o.motor ? { motor: o.motor } : {}),
    ...(o.alEliminar ? { alEliminar: o.alEliminar } : {}),
    ...(o.recuperada
      ? {
          recuperada: {
            estado: o.recuperada.juego,
            seq: o.recuperada.seq,
            asientos: o.recuperada.asientos.map((a) => ({
              player: a.player,
              tokenHash: a.tokenHash,
              bot: a.bot,
            })),
            rngBots: o.recuperada.rngBots,
          },
        }
      : {}),
  });
  if (!o.recuperada && o.crear !== false) {
    const d = nucleo.datosIniciales();
    await o.repo.crearPartida({
      id,
      codigo: nucleo.codigo,
      juego: d.estado,
      rngBots: d.rngBots,
      ts: reloj.ahora(),
    });
  }
  const m: Mundo = {
    repo: o.repo,
    id,
    reloj,
    salida,
    nucleo,
    ctl,
    registros,
    errores,
    completo: () => (ctl.ultimo as Instantanea).estado,
  };
  return m;
}

async function libre(m: Mundo): Promise<void> {
  await m.nucleo.libre();
}

async function entrarP(m: Mundo, conn: ConexionId, nombre: string, token?: string) {
  m.salida.conectar(conn);
  const r = m.nucleo.unirse(conn, { nombre, ...(token ? { token } : {}) });
  await libre(m);
  return r;
}

/**
 * Avanza el reloj por pasos esperando a que termine cada guardado: con una base asíncrona los
 * temporizadores que se programan tras un guardado deben verse con la hora que les corresponde.
 */
async function avanzarP(m: Mundo, ms: number, paso = 100): Promise<void> {
  for (let t = 0; t < ms; t += paso) {
    m.reloj.avanzar(Math.min(paso, ms - t));
    await libre(m);
  }
}

async function enviar(m: Mundo, conn: ConexionId, ref: number, a: Action): Promise<void> {
  m.nucleo.recibir(conn, accion(ref, a));
  await libre(m);
}

const connDeJugador = (p: PlayerId): ConexionId => `c${p.slice(1)}`;

/** Entran `humanos` (c1 anfitrión), se añaden `bots`, todos listos y empieza la partida. */
async function arrancarP(m: Mundo, humanos: number, bots = 0): Promise<Record<ConexionId, string>> {
  const tokens: Record<ConexionId, string> = {};
  let ref = 1;
  for (let i = 1; i <= humanos; i++) {
    const r = await entrarP(m, `c${i}`, `Jugador${i}`);
    if (!r.ok) throw new Error(`no entró c${i}: ${r.error}`);
    tokens[`c${i}`] = r.token;
  }
  for (let i = 0; i < bots; i++) await enviar(m, "c1", ref++, { type: "ADD_BOT" });
  for (let i = 2; i <= humanos; i++)
    await enviar(m, `c${i}`, ref++, { type: "SET_READY", ready: true });
  await enviar(m, "c1", ref, { type: "START_GAME" });
  if (m.completo().status === "LOBBY") throw new Error("la partida no empezó");
  return tokens;
}

const sinConexion = (e: GameEvent): boolean => e.type !== "PLAYER_CONNECTION";

// --- Repositorio ---

describe("repositorio SQLite", () => {
  it("(a) guardar y cargar devuelve un estado idéntico, incluido rngState, asientos y RNG de los bots", async () => {
    const repo = await repoMemoria();
    const m = await crearMundo({ repo, config: { mode: { type: "turn-limit", rounds: 3 } } });
    await arrancarP(m, 2, 1);
    await avanzarMucho(m, 40);
    const cargadas = await repo.cargarActivas();
    expect(cargadas).toHaveLength(1);
    const p = cargadas[0] as PartidaGuardada;
    expect(p.juego).toEqual(m.completo());
    expect(p.juego.rngState).toEqual(m.completo().rngState);
    expect(p.seq).toBe(m.nucleo.instantanea().seq);
    expect(p.rngBots).toEqual((m.ctl.ultimo as Instantanea).rngBots);
    expect(p.estado).toBe("curso");
    expect(p.codigo).toBe("ABC234");
    expect(p.asientos.map((a) => [a.player, a.bot, a.tokenHash === null])).toEqual(
      expect.arrayContaining([
        ["j1", false, false],
        ["j2", false, false],
        ["j3", true, true],
      ]),
    );
    expect(p.asientos.find((a) => a.player === "j3")?.nombre).toBe("Bot 1");
  });

  it("SPEC-ARQ-001 CA-3 (f): la base no contiene el token en claro, solo su hash", async () => {
    const dir = carpetaTemporal();
    const archivo = join(dir, "t.sqlite");
    const repo = await repoArchivo(archivo);
    const m = await crearMundo({ repo });
    const tokens = await arrancarSoloLobby(m);
    await libre(m);
    repo.cerrar(); // fuerza el vuelco del archivo (y del -wal si lo hay)
    const bytes = readdirSync(dir)
      .map((f) => readFileSync(join(dir, f)))
      .map((b) => b.toString("latin1"))
      .join("\n");
    expect(bytes.length).toBeGreaterThan(1000);
    for (const t of Object.values(tokens)) {
      expect(t).toMatch(/^[0-9a-f]{32}$/);
      expect(bytes).not.toContain(t);
    }
    // El hash sí está (la base guarda algo que permite reconocer el asiento).
    const abierto = await repoArchivo(archivo);
    const [p] = await abierto.cargarActivas();
    const humanos = p?.asientos.filter((a) => !a.bot) ?? [];
    expect(humanos).toHaveLength(2);
    expect(humanos.every((a) => /^[0-9a-f]{64}$/.test(a.tokenHash ?? ""))).toBe(true);
  });

  it("(e) aplicar las migraciones dos veces no falla ni duplica nada", async () => {
    const dir = carpetaTemporal();
    const url = `file:${join(dir, "m.sqlite")}`;
    const a = await abrirBase(url);
    await migrar(a.db);
    await migrar(a.db);
    a.cerrar();
    const b = await abrirBase(url); // reabrir vuelve a migrar
    await migrar(b.db);
    const filas = await b.cliente.execute("select count(*) as n from __drizzle_migrations");
    expect(Number(filas.rows[0]?.["n"])).toBe(2);
    b.cerrar();
  });

  it("crea la carpeta del archivo si no existe", async () => {
    const dir = carpetaTemporal();
    const repo = await repoArchivo(join(dir, "sub", "otra", "x.sqlite"));
    expect(await repo.cargarActivas()).toEqual([]);
    expect(existsSync(join(dir, "sub", "otra", "x.sqlite"))).toBe(true);
  });

  it("marcarTerminada, borrar, existeCodigo y purgar", async () => {
    const repo = await repoMemoria();
    const a = await crearMundo({ repo, codigo: "AAA222" });
    const b = await crearMundo({ repo, codigo: "BBB222", reloj: new RelojFalso(5_000_000) });
    await entrarP(a, "c1", "Ana");
    await entrarP(b, "c1", "Beto");
    expect(await repo.existeCodigo("AAA222")).toBe(true);
    expect(await repo.existeCodigo("ZZZ999")).toBe(false);
    expect((await repo.cargarActivas()).map((p) => p.codigo).sort()).toEqual(["AAA222", "BBB222"]);

    await repo.marcarTerminada(a.id);
    expect((await repo.cargarActivas()).map((p) => p.codigo)).toEqual(["BBB222"]);
    // Una terminada sigue ocupando su código hasta que se purga o se borra.
    expect(await repo.existeCodigo("AAA222")).toBe(true);

    // purgar: lo que no cambió desde antes de `antesDe` se borra (con sus asientos y su registro).
    expect(await repo.purgar(1_000_000)).toBe(0);
    expect(await repo.purgar(2_000_000)).toBe(1); // la de reloj 1_000_000
    expect(await repo.existeCodigo("AAA222")).toBe(false);
    expect(await repo.existeCodigo("BBB222")).toBe(true);

    await repo.borrar(b.id);
    expect(await repo.existeCodigo("BBB222")).toBe(false);
    expect(await repo.cargarActivas()).toEqual([]);
  });

  it("registrarAccion y el registro de cada cambio (una fila por seq, con acción y eventos)", async () => {
    const dir = carpetaTemporal();
    const url = `file:${join(dir, "r.sqlite")}`;
    const repo = await crearRepositorioSqlite(url);
    abiertos.push(repo);
    const m = await crearMundo({ repo });
    await entrarP(m, "c1", "Ana");
    await enviar(m, "c1", 1, { type: "ADD_BOT" });
    await repo.registrarAccion(m.id, 9999, "j1", { type: "X" }, [], 1);
    repo.cerrar();
    const base = await abrirBase(url);
    const filas = await base.cliente.execute(
      "select seq, jugador, accion from acciones order by seq",
    );
    base.cerrar();
    const [primera, segunda, extra] = filas.rows;
    expect(filas.rows).toHaveLength(3);
    expect(primera).toMatchObject({ seq: 1, jugador: "sistema" });
    expect(JSON.parse(String(primera?.["accion"]))).toEqual({ type: "SISTEMA", motivo: "UNIRSE" });
    expect(segunda).toMatchObject({ seq: 2, jugador: "j1" });
    expect(JSON.parse(String(segunda?.["accion"]))).toEqual({ type: "ADD_BOT" });
    expect(extra).toMatchObject({ seq: 9999 });
  });

  it("dos partidas con el mismo código no caben (código único)", async () => {
    const repo = await repoMemoria();
    await crearMundo({ repo, codigo: "AAA222" });
    await expect(crearMundo({ repo, codigo: "AAA222" })).rejects.toThrow();
  });
});

/** Lobby con dos humanos y un bot, sin empezar. */
async function arrancarSoloLobby(m: Mundo): Promise<Record<ConexionId, string>> {
  const tokens: Record<ConexionId, string> = {};
  for (const [i, n] of ["Ana", "Beto"].entries()) {
    const r = await entrarP(m, `c${i + 1}`, n);
    if (!r.ok) throw new Error(r.error);
    tokens[`c${i + 1}`] = r.token;
  }
  await enviar(m, "c1", 1, { type: "ADD_BOT" });
  return tokens;
}

/** Juega `n` pasos (acción humana, o 700 ms de reloj para los bots), sin pasar de GAME_OVER. */
async function avanzarMucho(m: Mundo, n: number, rng: Rng = createRng(11)): Promise<void> {
  for (let i = 0; i < n; i++) {
    if (m.completo().status === "GAME_OVER") return;
    await paso(m, rng);
  }
}

/** Un paso de juego: un humano actúa, o corre el reloj (bots y plazos). */
async function paso(m: Mundo, rngH: Rng, conn?: (p: PlayerId) => ConexionId): Promise<void> {
  const e = m.completo();
  const actores = nextActors(e);
  const hayBot = actores.some((p) => e.players[p]?.isBot === true);
  // Los bots van primero (700 ms de reloj): así hay cortes con el bot ya jugado y un humano sin hacerlo.
  const humano = hayBot ? undefined : actores.find((p) => e.players[p]?.isBot === false);
  if (humano !== undefined) {
    const c = (conn ?? connDeJugador)(humano);
    const vista = estadoDeMirada(m.nucleo.instantanea().estado, snapshotPrivado(e, humano), humano);
    const a = botAction(vista, humano, rngH);
    const antes = m.nucleo.instantanea().seq;
    await enviar(m, c, 100_000 + antes, a);
    if (m.nucleo.instantanea().seq === antes) {
      throw new Error(`el humano ${humano} no avanzó con ${JSON.stringify(a)}`);
    }
    return;
  }
  m.reloj.avanzar(700);
  await libre(m);
}

// --- Orden: guardar antes de transmitir; revertir si falla ---

describe("guardar antes de transmitir", () => {
  it("la difusión espera a que se cumpla el guardado y lo que llega mientras tanto se encola en orden", async () => {
    const repo = await repoMemoria();
    const m = await crearMundo({ repo });
    await entrarP(m, "c1", "Ana");
    await entrarP(m, "c2", "Beto");
    m.salida.limpiar();
    m.ctl.retener = true;

    m.nucleo.recibir("c2", accion(1, { type: "SET_READY", ready: true }));
    // El cambio está en memoria, guardándose: nadie ha recibido nada y el núcleo está ocupado.
    expect(m.nucleo.ocupado).toBe(true);
    expect(m.salida.enviados).toEqual([]);
    expect(m.ctl.retenidos).toBe(1);

    // Mientras tanto llegan dos mensajes más: se encolan (no se procesan ni se guardan aún).
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: false }));
    m.nucleo.recibir("c2", accion(3, { type: "SET_READY", ready: true }));
    expect(m.ctl.retenidos).toBe(1);
    expect(m.salida.enviados).toEqual([]);

    m.ctl.soltar();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 20));
    // Primero se transmitió la seq guardada, y recién entonces se procesó el siguiente mensaje.
    expect(m.salida.de("c1").filter((x) => x.type === "events")).toHaveLength(1);
    expect(m.ctl.retenidos).toBe(1);
    m.ctl.soltar();
    await new Promise((r) => setTimeout(r, 20));
    m.ctl.soltar();
    await libre(m);
    expect(m.nucleo.ocupado).toBe(false);

    const seqs = m.salida.de("c1").flatMap((x) => (x.type === "events" ? [x.seq] : []));
    expect(seqs).toEqual([3, 4, 5]);
    // Orden: cada «guardado:n» ocurre antes de su difusión y las seq son consecutivas.
    expect(m.ctl.orden.filter((o) => o.startsWith("guardar:")).slice(-3)).toEqual([
      "guardar:3",
      "guardar:4",
      "guardar:5",
    ]);
    expect(m.completo().players["j2"]?.ready).toBe(true);
  });

  it("si guardar falla, la acción se revierte, el emisor recibe un error y la sala sigue igual que lo guardado", async () => {
    const repo = await repoMemoria();
    const m = await crearMundo({ repo });
    await entrarP(m, "c1", "Ana");
    await entrarP(m, "c2", "Beto");
    const seq0 = m.nucleo.instantanea().seq;
    const antes = m.nucleo.instantanea().estado;
    m.salida.limpiar();
    m.ctl.fallar = 1;

    m.nucleo.recibir("c2", accion(7, { type: "SET_READY", ready: true }));
    await libre(m);

    expect(m.nucleo.instantanea().seq).toBe(seq0);
    expect(m.nucleo.instantanea().estado).toEqual(antes);
    expect(m.completo()).toEqual((m.ctl.ultimo as Instantanea).estado);
    expect(m.salida.de("c1")).toEqual([]); // nadie vio el cambio
    const err = m.salida.ultimo("c2", "error");
    expect(err).toMatchObject({ code: "INVALID_ACTION", actionRef: 7 });
    expect(err?.message).toMatch(/guardar/i);
    expect(m.registros.some((r) => r.includes("no se pudo guardar"))).toBe(true);

    // Reintentando, funciona y la seq no deja huecos.
    await enviar(m, "c2", 8, { type: "SET_READY", ready: true });
    expect(m.nucleo.instantanea().seq).toBe(seq0 + 1);
    expect((m.ctl.ultimo as Instantanea).seq).toBe(seq0 + 1);
    expect(m.salida.ultimo("c1", "events")?.state.players["j2"]?.ready).toBe(true);
  });

  it("un guardado que lanza de forma síncrona también revierte", async () => {
    const m = await crearMundo({ repo: await repoMemoria() });
    await entrarP(m, "c1", "Ana");
    await entrarP(m, "c2", "Beto");
    const seq0 = m.nucleo.instantanea().seq;
    const real = m.ctl.guardar.bind(m.ctl);
    m.ctl.guardar = () => {
      throw new Error("síncrono");
    };
    m.nucleo.recibir("c2", accion(1, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea().seq).toBe(seq0);
    expect(m.salida.ultimo("c2", "error")).toMatchObject({ code: "INVALID_ACTION", actionRef: 1 });
    m.ctl.guardar = real;
    await enviar(m, "c2", 2, { type: "SET_READY", ready: true });
    expect(m.nucleo.instantanea().seq).toBe(seq0 + 1);
  });

  it("una conexión que entra o sale no se deshace si no se guarda: se transmite y el siguiente guardado lo recoge", async () => {
    const m = await crearMundo({ repo: await repoMemoria() });
    await entrarP(m, "c1", "Ana");
    await entrarP(m, "c2", "Beto");
    const seq0 = m.nucleo.instantanea().seq;
    m.ctl.fallar = 1;
    m.nucleo.salir("c2", false);
    await libre(m);
    expect(m.nucleo.instantanea().seq).toBe(seq0 + 1);
    expect(m.nucleo.instantanea().estado.players["j2"]?.connection).toBe("reconnecting");
    expect(m.completo().players["j2"]?.connection).toBe("connected"); // lo guardado aún no
    // El siguiente guardado ya lo recoge.
    await enviar(m, "c1", 1, { type: "SET_READY", ready: true });
    expect(m.completo().players["j2"]?.connection).toBe("reconnecting");
  });

  it("un fallo al guardar la jugada de un bot revierte también el RNG del bot, y el reintento juega lo mismo", async () => {
    const config = { mode: { type: "turn-limit", rounds: 3 } } as const;
    const juego = async (fallar: boolean) => {
      const m = await crearMundo({ repo: await repoMemoria(), config, semilla: 9 });
      await arrancarP(m, 1, 1);
      // Hasta que le toque al bot.
      const rng = createRng(11);
      for (let i = 0; i < 200; i++) {
        const e = m.completo();
        if (nextActors(e).some((p) => e.players[p]?.isBot === true)) break;
        await paso(m, rng);
      }
      const e = m.completo();
      expect(nextActors(e).some((p) => e.players[p]?.isBot === true)).toBe(true);
      const rngAntes = (m.ctl.ultimo as Instantanea).rngBots;
      const seq = m.nucleo.instantanea().seq;
      if (fallar) {
        m.ctl.fallar = 1;
        m.reloj.avanzar(700);
        await libre(m);
        expect(m.nucleo.instantanea().seq).toBe(seq); // revertida
        expect(m.nucleo.datosIniciales().rngBots).toEqual(rngAntes); // RNG de los bots intacto
        m.reloj.avanzar(10 * 60 * 1000); // el reintento llega con el retroceso
        await libre(m);
      } else {
        m.reloj.avanzar(700);
        await libre(m);
      }
      return {
        seq: m.nucleo.instantanea().seq,
        estado: m.completo(),
        rngBots: (m.ctl.ultimo as Instantanea).rngBots,
      };
    };
    const normal = await juego(false);
    const conFallo = await juego(true);
    expect(normal.seq).toBeGreaterThan(0);
    expect(conFallo.estado.territories).toEqual(normal.estado.territories);
    expect(conFallo.estado.rngState).toEqual(normal.estado.rngState);
    expect(conFallo.rngBots).toEqual(normal.rngBots);
  });
});

// --- Retroceso ante fallos persistentes (arrastre 4) ---

describe("fallos consecutivos de un bot rechazado + applyTimeout", () => {
  const CONFIG = {
    mapId: "prueba",
    turnTimerSeconds: null,
    mode: { type: "turn-limit", rounds: 3 },
    initialPlacement: "simultaneous",
  } as const;

  it("con applyTimeout fallando siempre, los reintentos se espacian y el registro no se llena", async () => {
    const m2 = await crearMundoConMotorMutable({ repo: await repoMemoria(), config: CONFIG });
    await arrancarP(m2.m, 1, 1);
    // Hasta que le toque al bot.
    const rng = createRng(3);
    for (let i = 0; i < 300; i++) {
      const e = m2.m.completo();
      if (nextActors(e).some((p) => e.players[p]?.isBot === true)) break;
      await paso(m2.m, rng);
    }
    m2.motor.roto = true;

    const registrosAntes = m2.m.registros.length;
    const seq = m2.m.nucleo.instantanea().seq;
    const inicio = m2.m.reloj.ahora();
    const intentos: number[] = [];
    // Una hora de reloj simulado en pasos de 100 ms.
    for (let t = 0; t < 3600 * 10; t++) {
      const antes = m2.motor.llamadas;
      m2.m.reloj.avanzar(100);
      if (m2.motor.llamadas !== antes) intentos.push(m2.m.reloj.ahora() - inicio);
    }
    expect(m2.m.nucleo.instantanea().seq).toBe(seq); // sin avance: la partida sigue atascada
    // Sin retroceso habría ~5100 reintentos por hora (cada 700 ms); con él, unas pocas decenas.
    const jugadas = intentos.length;
    expect(jugadas).toBeGreaterThan(5);
    expect(jugadas).toBeLessThan(40);
    // Cada espera es al menos tan larga como la anterior (retroceso exponencial hasta el tope).
    const esperas = intentos.slice(1).map((t, i) => t - (intentos[i] as number));
    for (let i = 1; i < esperas.length; i++) {
      expect(esperas[i] as number).toBeGreaterThanOrEqual((esperas[i - 1] as number) - 1);
    }
    expect(Math.max(...esperas)).toBeLessThanOrEqual(5 * 60 * 1000 + 700);
    // El registro: unas pocas líneas (potencias de 2), no una por intento.
    const nuevos = m2.m.registros.length - registrosAntes;
    expect(nuevos).toBeGreaterThan(0);
    expect(nuevos).toBeLessThan(30);
  });

  it("cuando el motor se recupera, el contador se reinicia y la partida sigue", async () => {
    const x = await crearMundoConMotorMutable({ repo: await repoMemoria(), config: CONFIG });
    await arrancarP(x.m, 1, 1);
    const rng = createRng(3);
    for (let i = 0; i < 300; i++) {
      const e = x.m.completo();
      if (nextActors(e).some((p) => e.players[p]?.isBot === true)) break;
      await paso(x.m, rng);
    }
    const seq = x.m.nucleo.instantanea().seq;
    x.motor.roto = true;
    x.m.reloj.avanzar(60_000);
    await libre(x.m);
    expect(x.m.nucleo.instantanea().seq).toBe(seq);
    x.motor.roto = false;
    x.m.reloj.avanzar(10 * 60 * 1000);
    await libre(x.m);
    expect(x.m.nucleo.instantanea().seq).toBeGreaterThan(seq);
  });
});

/** Un motor que se puede «romper» a mitad de la partida (rechaza acciones de bots y los plazos). */
async function crearMundoConMotorMutable(o: OpcionesMundo) {
  const { applyAction, applyTimeout } = await import("@territorios/shared");
  const estado = { roto: false, llamadas: 0 };
  const motor: Motor = {
    applyAction(s, p, a, rng, now) {
      if (estado.roto && s.players[p]?.isBot === true) {
        estado.llamadas++;
        return { ok: false, error: "INVALID_ACTION" };
      }
      return applyAction(s, p, a, rng, now);
    },
    applyTimeout(s, rng, now) {
      if (estado.roto) return { ok: false, error: "INVALID_ACTION" };
      return applyTimeout(s, rng, now);
    },
  };
  const m = await crearMundo({ ...o, motor });
  return {
    m,
    motor: {
      get roto() {
        return estado.roto;
      },
      set roto(v: boolean) {
        estado.roto = v;
      },
      get llamadas() {
        return estado.llamadas;
      },
    },
  };
}

// --- Recuperación ---

const CONFIG_CORTA = {
  mapId: "prueba",
  turnTimerSeconds: null,
  mode: { type: "turn-limit", rounds: 3 },
  initialPlacement: "simultaneous",
} as const satisfies Partial<GameConfig>;

interface Corrida {
  eventos: GameEvent[];
  final: GameState;
  /** Veces que se «reinició» el servidor. */
  reinicios: number;
  cortadoEn: GameState | null;
  /** RNG de los bots al cortar y al empezar la partida (deben diferir: el bot ya jugó). */
  rngBotsAlCortar: RngState | null;
  rngBotsInicial: RngState;
}

/**
 * Juega una partida completa con 2 humanos y 1 bot. Si hay `cortar`, al cumplirse por `vez`-ésima vez
 * descarta el núcleo, recupera la partida de la base con otro núcleo, reconecta a los humanos con sus
 * tokens y sigue. Los humanos juegan con un RNG propio (`createRng(77)`), igual en ambas corridas.
 */
async function corrida(
  config: Partial<GameConfig>,
  semilla: number,
  cortar?: { si: (e: GameState) => boolean; vez: number },
): Promise<Corrida> {
  const repo = await repoMemoria();
  const reloj = new RelojFalso();
  let m = await crearMundo({ repo, reloj, config, semilla });
  const tokens = await arrancarP(m, 2, 1);
  const rngH = createRng(77);
  const previos: GameEvent[] = [];
  const recoger = (mundo: Mundo): GameEvent[] =>
    mundo.salida
      .de("c1")
      .concat(mundo.salida.de("r1"))
      .flatMap((x) => (x.type === "events" ? x.events : []));
  let hits = 0;
  let reinicios = 0;
  let cortadoEn: GameState | null = null;
  let rngBotsAlCortar: RngState | null = null;
  const rngBotsInicial = m.nucleo.datosIniciales().rngBots;
  const conn = (p: PlayerId): ConexionId => (reinicios > 0 ? `r${p.slice(1)}` : `c${p.slice(1)}`);
  for (let i = 0; i < 20_000; i++) {
    const e = m.completo();
    if (e.status === "GAME_OVER") break;
    if (cortar && reinicios === 0 && cortar.si(e) && ++hits === cortar.vez) {
      cortadoEn = structuredClone(e);
      await libre(m);
      rngBotsAlCortar = m.nucleo.datosIniciales().rngBots;
      previos.push(...recoger(m));
      await m.nucleo.cerrar();
      const [p] = await repo.cargarActivas();
      m = await crearMundo({ repo, reloj, recuperada: p as PartidaGuardada });
      await m.nucleo.reanudar();
      for (const [c, token] of Object.entries(tokens)) {
        const r = await entrarP(m, `r${c.slice(1)}`, "x", token);
        expect(r.ok && r.player).toBe(`j${c.slice(1)}`);
      }
      reinicios++;
      continue;
    }
    await paso(m, rngH, conn);
  }
  const final = m.completo();
  expect(final.status).toBe("GAME_OVER");
  return {
    eventos: [...previos, ...recoger(m)].filter(sinConexion),
    final,
    reinicios,
    cortadoEn,
    rngBotsAlCortar,
    rngBotsInicial,
  };
}

/** Busca la primera semilla (de 1 a 60) en la que `si` se cumple en algún momento de la partida. */
async function semillaCon(
  config: Partial<GameConfig>,
  si: (e: GameState) => boolean,
): Promise<number> {
  for (let semilla = 1; semilla <= 60; semilla++) {
    const repo = await repoMemoria();
    const m = await crearMundo({ repo, config, semilla });
    await arrancarP(m, 2, 1);
    const rng = createRng(77);
    for (let i = 0; i < 20_000; i++) {
      const e = m.completo();
      if (si(e)) return semilla;
      if (e.status === "GAME_OVER") break;
      await paso(m, rng);
    }
  }
  throw new Error("ninguna semilla de 1 a 60 llega a ese punto");
}

const CORTES: {
  nombre: string;
  config: Partial<GameConfig>;
  si: (e: GameState) => boolean;
  /** En la preparación el bot no usa su RNG: solo en turno se exige que ya haya avanzado. */
  rngAvanzado: boolean;
}[] = [
  {
    nombre: "en turno (fase de ataque, segunda ronda, el bot ya jugó)",
    rngAvanzado: true,
    config: CONFIG_CORTA,
    si: (e) => e.status === "IN_TURN" && e.phase === "ATTACK" && e.turn >= 5,
  },
  {
    nombre: "con una conquista pendiente de mover ejércitos",
    rngAvanzado: true,
    config: CONFIG_CORTA,
    si: (e) => e.status === "IN_TURN" && e.turn >= 5 && e.pendingConquestMove !== null,
  },
  {
    nombre: "con una defensa pendiente (el defensor elige dados)",
    rngAvanzado: true,
    config: { ...CONFIG_CORTA, defenderDice: "defender-chooses", allowAutoAttack: false },
    si: (e) => e.status === "IN_TURN" && e.turn >= 5 && e.pendingDefense !== null,
  },
  {
    nombre: "en la colocación simultánea (el bot ya confirmó, un humano no)",
    rngAvanzado: false,
    config: CONFIG_CORTA,
    si: (e) =>
      e.status === "SETUP_PLACE" &&
      (e.setup?.confirmed.includes("j3") ?? false) &&
      (e.setup?.confirmed.length ?? 0) < 3,
  },
  {
    nombre: "en la elección de cuartel (el bot ya eligió)",
    rngAvanzado: false,
    config: { ...CONFIG_CORTA, mode: { type: "headquarters", short: true } },
    si: (e) => e.status === "SETUP_HQ" && Object.hasOwn(e.pendingHqChoices, "j3"),
  },
];

describe("SPEC-ARQ-001 CA-3 (b): reiniciar a mitad de partida no cambia la partida", () => {
  for (const corte of CORTES) {
    it(`corte ${corte.nombre}: mismos eventos y mismo ganador que sin interrupción`, async () => {
      const semilla = await semillaCon(corte.config, corte.si);
      const sinCorte = await corrida(corte.config, semilla);
      const conCorte = await corrida(corte.config, semilla, { si: corte.si, vez: 1 });
      expect(conCorte.reinicios).toBe(1);
      expect(conCorte.cortadoEn).not.toBeNull();
      // El bot ya había jugado al cortar: su RNG avanzó y hay que restaurarlo para seguir igual.
      if (corte.rngAvanzado) {
        expect(conCorte.rngBotsAlCortar).not.toEqual(conCorte.rngBotsInicial);
      }
      expect(corte.si(conCorte.cortadoEn as GameState)).toBe(true);
      expect(conCorte.eventos.length).toBeGreaterThan(20);
      expect(conCorte.eventos).toEqual(sinCorte.eventos);
      expect(conCorte.final.lastWinner).toEqual(sinCorte.final.lastWinner);
      expect(conCorte.final.lastWinner).not.toBeNull();
      expect(conCorte.final.rngState).toEqual(sinCorte.final.rngState);
      expect(conCorte.final.territories).toEqual(sinCorte.final.territories);
      expect(conCorte.final.turn).toBe(sinCorte.final.turn);
    }, 60_000);
  }

  it("varios cortes: cortar más tarde (la 5.ª vez que es el turno de ataque) tampoco cambia nada", async () => {
    const si = (e: GameState) => e.status === "IN_TURN" && e.phase === "ATTACK";
    const semilla = 7;
    const a = await corrida(CONFIG_CORTA, semilla);
    const b = await corrida(CONFIG_CORTA, semilla, { si, vez: 5 });
    expect(b.eventos).toEqual(a.eventos);
    expect(b.final.lastWinner).toEqual(a.final.lastWinner);
  }, 60_000);
});

describe("recuperación de una sala", () => {
  async function conPartidaAMedias() {
    const repo = await repoMemoria();
    const reloj = new RelojFalso();
    const m = await crearMundo({ repo, reloj, config: { ...CONFIG_CORTA, turnTimerSeconds: 30 } });
    const tokens = await arrancarP(m, 2, 1);
    const rng = createRng(77);
    await avanzarMucho(m, 12, rng);
    expect(m.completo().status).not.toBe("LOBBY");
    await libre(m);
    return { repo, reloj, m, tokens, rng };
  }

  async function recuperar(
    repo: Repositorio,
    reloj: RelojFalso,
    extra: Partial<OpcionesMundo> = {},
  ) {
    const [p] = await repo.cargarActivas();
    const m = await crearMundo({ repo, reloj, recuperada: p as PartidaGuardada, ...extra });
    await m.nucleo.reanudar();
    return m;
  }

  it("(c) el token de un jugador sigue valiendo y uno inventado no", async () => {
    const { repo, reloj, m, tokens } = await conPartidaAMedias();
    await m.nucleo.cerrar();
    const n = await recuperar(repo, reloj);
    expect(n.completo().players["j1"]?.connection).toBe("reconnecting");
    expect(n.completo().players["j2"]?.connection).toBe("reconnecting");
    expect(n.completo().players["j3"]?.isBot).toBe(true);

    const r2 = await entrarP(n, "x2", "Otro", tokens["c2"]);
    expect(r2).toMatchObject({ ok: true, rol: "player", player: "j2", token: tokens["c2"] });
    expect(n.completo().players["j2"]?.connection).toBe("connected");
    const sync = n.salida.ultimo("x2", "sync");
    expect(sync?.you).toEqual({ role: "player", player: "j2" });
    expect(n.salida.ultimo("x2", "private")?.snapshot).toBeDefined();

    // Un token inventado (con partida empezada) solo da un espectador, nunca un asiento.
    const falso = await entrarP(n, "x9", "Intruso", "0".repeat(32));
    expect(falso).toMatchObject({ ok: true, rol: "spectator", player: null, token: "" });
    expect(n.salida.ultimo("x9", "private")).toBeUndefined();
    // El token de otro asiento del mismo origen sigue funcionando con el otro humano.
    const r1 = await entrarP(n, "x1", "Ana", tokens["c1"]);
    expect(r1).toMatchObject({ ok: true, player: "j1" });
  });

  it("(d) un plazo ya vencido al reiniciar no se resuelve de inmediato: se alarga a RECONNECT_SECONDS", async () => {
    const { repo, reloj, m } = await conPartidaAMedias();
    await m.nucleo.cerrar();
    const e0 = m.completo();
    const plazoViejo = e0.turnDeadline;
    expect(plazoViejo).not.toBeNull();
    // El servidor estuvo caído una hora: el plazo guardado quedó muy atrás.
    reloj.avanzar(60 * 60 * 1000);
    expect(reloj.ahora()).toBeGreaterThan(plazoViejo as number);
    const n = await recuperar(repo, reloj, { reconnectSeconds: 90 });
    const arranque = reloj.ahora();
    expect(n.completo().turnDeadline).toBe(arranque + 90_000);
    expect(n.completo().turn).toBe(e0.turn);
    expect(n.completo().status).toBe(e0.status);
    // Nada se resolvió: sin TURN_TIMED_OUT al instante ni 89 s después.
    reloj.avanzar(89_000);
    await libre(n);
    const hechos = n.ctl.todos.flatMap((i) => i.registro?.eventos ?? []);
    expect(hechos.some((ev) => ev.type === "TURN_TIMED_OUT")).toBe(false);
    expect(n.completo().turn).toBe(e0.turn);
  });

  it("(d) un plazo que aún no vence y es posterior al margen se conserva (solo se alarga lo que quedaría corto)", async () => {
    const { repo, reloj, m } = await conPartidaAMedias();
    await m.nucleo.cerrar();
    const plazo = m.completo().turnDeadline as number;
    const n = await recuperar(repo, reloj, { reconnectSeconds: 1 });
    expect(n.completo().turnDeadline).toBe(Math.max(plazo, reloj.ahora() + 1000));
  });

  it("D10: tras recuperar, pasados RECONNECT_SECONDS sin volver el humano queda away y se resuelve su turno", async () => {
    const { repo, reloj, m } = await conPartidaAMedias();
    await m.nucleo.cerrar();
    const n = await recuperar(repo, reloj, { reconnectSeconds: 60 });
    reloj.avanzar(59_999);
    await libre(n);
    expect(n.completo().players["j1"]?.connection).toBe("reconnecting");
    reloj.avanzar(1);
    await libre(n);
    expect(n.completo().players["j1"]?.connection).toBe("away");
    expect(n.completo().players["j2"]?.connection).toBe("away");
  });

  it("los humanos away al apagar vuelven a quedar reconnecting (D10: todos)", async () => {
    const repo = await repoMemoria();
    const reloj = new RelojFalso();
    const m = await crearMundo({ repo, reloj, config: CONFIG_CORTA, reconnectSeconds: 10 });
    await arrancarP(m, 2, 1);
    m.nucleo.salir("c2", false);
    reloj.avanzar(10_000);
    await libre(m);
    expect(m.completo().players["j2"]?.connection).toBe("away");
    await m.nucleo.cerrar();
    const n = await recuperar(repo, reloj, { reconnectSeconds: 10 });
    expect(n.completo().players["j2"]?.connection).toBe("reconnecting");
  });

  it("reanudar reprograma los bots y los ausentes con el Reloj (la partida avanza sola)", async () => {
    const repo = await repoMemoria();
    const reloj = new RelojFalso();
    const m = await crearMundo({ repo, reloj, config: CONFIG_CORTA, reconnectSeconds: 10 });
    await arrancarP(m, 1, 2);
    m.nucleo.salir("c1", false);
    await libre(m);
    await m.nucleo.cerrar();
    const n = await recuperar(repo, reloj, { reconnectSeconds: 10 });
    const seq = n.nucleo.instantanea().seq;
    for (let i = 0; i < 40_000 && n.completo().status !== "GAME_OVER"; i++) {
      reloj.avanzar(700);
      await libre(n);
    }
    expect(n.completo().status).toBe("GAME_OVER");
    expect(n.nucleo.instantanea().seq).toBeGreaterThan(seq);
  }, 60_000);

  it("el plazo de preparación (D8) se retoma con la misma decisión: no se reinicia, solo se alarga", async () => {
    const repo = await repoMemoria();
    const reloj = new RelojFalso();
    const m = await crearMundo({
      repo,
      reloj,
      config: { ...CONFIG_CORTA, turnTimerSeconds: 30 },
      reconnectSeconds: 20,
    });
    await arrancarP(m, 2, 0);
    const e = m.completo();
    expect(e.status).toBe("SETUP_PLACE");
    expect(e.turnDeadline).toBe(reloj.ahora() + 90_000); // 3 × 30 s
    await m.nucleo.cerrar();
    reloj.avanzar(60_000); // quedaban 30 s; el margen (20 s) no alarga
    const n = await recuperar(repo, reloj, { reconnectSeconds: 20 });
    expect(n.completo().turnDeadline).toBe(e.turnDeadline);
    expect(n.nucleo.plazoPreparacion).toBe(e.turnDeadline);
    // Los plazos de preparación que siguen cambian con la misma regla (no quedó clave vieja):
    // al vencer el plazo, se resuelve la colocación pendiente con TURN_TIMED_OUT.
    await avanzarP(n, 30_000);
    const hechos = n.ctl.todos.flatMap((i) => i.registro?.eventos ?? []);
    expect(hechos.some((ev) => ev.type === "TURN_TIMED_OUT")).toBe(true);
  });

  it("un lobby recuperado conserva sus asientos, sus bots y su anfitrión; el vencimiento libera los vacíos", async () => {
    const repo = await repoMemoria();
    const reloj = new RelojFalso();
    const m = await crearMundo({ repo, reloj, reconnectSeconds: 30 });
    const tokens = await arrancarP2lobby(m);
    await m.nucleo.cerrar();
    const n = await recuperar(repo, reloj, { reconnectSeconds: 30 });
    expect(n.completo().status).toBe("LOBBY");
    expect(Object.keys(n.completo().players).sort()).toEqual(["j1", "j2", "j3"]);
    expect(n.completo().players["j3"]?.isBot).toBe(true);
    const r = await entrarP(n, "y1", "Ana", tokens["c1"]);
    expect(r).toMatchObject({ ok: true, player: "j1" });
    // j2 no vuelve: a los 30 s se libera su asiento; el bot sigue.
    reloj.avanzar(30_000);
    await libre(n);
    expect(Object.keys(n.completo().players).sort()).toEqual(["j1", "j3"]);
    const nuevo = await entrarP(n, "y5", "Carla");
    expect(nuevo).toMatchObject({ ok: true, rol: "player" });
  });

  it("recuperarPartidas: purga lo antiguo, no carga terminadas ni abandonadas y sigue si una sala falla", async () => {
    const repo = await repoMemoria();
    const reloj = new RelojFalso(10_000_000_000);
    const crear = async (codigo: string, ts: number) => {
      const m = await crearMundo({ repo, codigo, reloj: new RelojFalso(ts) });
      await entrarP(m, "c1", "Ana");
      return m;
    };
    const viva = await crear("VIV222", 10_000_000_000 - 1000);
    const vieja = await crear("VIE222", 10_000_000_000 - 8 * 24 * 3600 * 1000);
    const terminada = await crear("TER222", 10_000_000_000 - 1000);
    const rota = await crear("ROT222", 10_000_000_000 - 500);
    await repo.marcarTerminada(terminada.id);
    const creadas: string[] = [];
    const errores: string[] = [];
    const r = await recuperarPartidas(
      repo,
      reloj.ahora(),
      async (p) => {
        if (p.codigo === "ROT222") throw new Error("sala rota");
        creadas.push(p.codigo);
      },
      (msg) => errores.push(msg),
    );
    expect(creadas).toEqual(["VIV222"]);
    expect(r).toEqual({ recuperadas: 1, purgadas: 1, fallidas: ["ROT222"] });
    expect(errores).toHaveLength(1);
    expect(await repo.existeCodigo("VIE222")).toBe(false);
    expect(await repo.existeCodigo("TER222")).toBe(true);
    void viva;
    void vieja;
    void rota;
  });

  it("una fila ilegible se omite y no impide cargar las demás", async () => {
    const dir = carpetaTemporal();
    const url = `file:${join(dir, "x.sqlite")}`;
    const repo = await crearRepositorioSqlite(url);
    abiertos.push(repo);
    const buena = await crearMundo({ repo, codigo: "BUE222" });
    await entrarP(buena, "c1", "Ana");
    const mala = await crearMundo({ repo, codigo: "MAL222" });
    await entrarP(mala, "c1", "Beto");
    const base = await abrirBase(url);
    await base.cliente.execute({
      sql: "update partidas set estado_json = ? where codigo = 'MAL222'",
      args: ["{no es json"],
    });
    base.cerrar();
    const errores: unknown[] = [];
    const original = console.error;
    console.error = (...a: unknown[]) => void errores.push(a);
    try {
      const cargadas = await repo.cargarActivas();
      expect(cargadas.map((p) => p.codigo)).toEqual(["BUE222"]);
    } finally {
      console.error = original;
    }
    expect(errores).toHaveLength(1);
  });
});

async function arrancarP2lobby(m: Mundo): Promise<Record<ConexionId, string>> {
  const t = await arrancarSoloLobby(m);
  await libre(m);
  return t;
}

// --- Cierre y eliminación ---

describe("cerrar() y eliminación de la sala", () => {
  it("cerrar cancela el plan, las reconexiones y la eliminación, y la sala ya no admite nada", async () => {
    const repo = await repoMemoria();
    const reloj = new RelojFalso();
    const m = await crearMundo({ repo, reloj, config: { ...CONFIG_CORTA, turnTimerSeconds: 30 } });
    await arrancarP(m, 2, 1);
    m.nucleo.salir("c2", false); // temporizador de reconexión
    await libre(m);
    expect(reloj.pendientes).toBeGreaterThan(0);
    await m.nucleo.cerrar();
    expect(reloj.pendientes).toBe(0);
    const seq = m.nucleo.instantanea().seq;
    m.salida.limpiar();
    m.nucleo.recibir("c1", accion(1, { type: "END_PHASE" }));
    const r = m.nucleo.unirse("zz", { nombre: "Tarde" });
    expect(r.ok).toBe(false);
    reloj.avanzar(10 * 60 * 1000);
    expect(m.nucleo.instantanea().seq).toBe(seq);
    expect(m.salida.enviados).toEqual([]);
  });

  it("cerrar espera al guardado en curso", async () => {
    const m = await crearMundo({ repo: await repoMemoria() });
    await entrarP(m, "c1", "Ana");
    m.ctl.retener = true;
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    let cerrado = false;
    const p = m.nucleo.cerrar().then(() => (cerrado = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(cerrado).toBe(false);
    m.ctl.soltar();
    await p;
    expect(cerrado).toBe(true);
    expect(m.ctl.guardados).toBeGreaterThan(0);
  });

  it("el lobby vacío se elimina a los 30 min y su fila se borra de la base", async () => {
    const repo = await repoMemoria();
    let eliminadas = 0;
    const m = await crearMundo({ repo, alEliminar: () => eliminadas++ });
    await entrarP(m, "c1", "Ana");
    m.nucleo.salir("c1", true);
    await libre(m);
    expect(await repo.existeCodigo("ABC234")).toBe(true);
    m.reloj.avanzar(30 * 60 * 1000 - 1);
    expect(eliminadas).toBe(0);
    m.reloj.avanzar(1);
    await new Promise((r) => setTimeout(r, 20));
    expect(eliminadas).toBe(1);
    expect(m.ctl.borrados).toBe(1);
    expect(await repo.existeCodigo("ABC234")).toBe(false);
    expect(await repo.cargarActivas()).toEqual([]);
  });

  it("la crónica de una partida en curso solo se la lleva quien tiene asiento en ella", async () => {
    const repo = await repoMemoria();
    const m = await crearMundo({ repo, config: CONFIG_CORTA });
    const tokens = await arrancarP(m, 1, 2);
    const hash = createHash("sha256").update(tokens["c1"] as string).digest("hex");
    expect(await repo.cronica("ABC234")).toBeNull();
    expect(await repo.cronica("ABC234", "otro")).toBeNull();
    expect((await repo.cronica("ABC234", hash))?.length).toBeGreaterThan(0);
  });

  it("una partida terminada sin nadie conectado se elimina a los 30 min y borra su fila; con alguien conectado no", async () => {
    const repo = await repoMemoria();
    let eliminadas = 0;
    const m = await crearMundo({
      repo,
      config: { ...CONFIG_CORTA, mode: { type: "turn-limit", rounds: 1 } },
      alEliminar: () => eliminadas++,
    });
    await arrancarP(m, 1, 2);
    const rng = createRng(5);
    for (let i = 0; i < 20_000 && m.completo().status !== "GAME_OVER"; i++) await paso(m, rng);
    expect(m.completo().status).toBe("GAME_OVER");
    expect((await repo.cargarActivas()).length).toBe(0); // ya no es «activa»: está terminada
    // Su crónica reconstruye el tablero final (estadísticas y repetición).
    const cronica = await repo.cronica("ABC234");
    expect(cuadrosDe(cronica ?? []).at(-1)?.tablero).toEqual(
      m.nucleo.instantanea().estado.territories,
    );
    expect(await repo.existeCodigo("ABC234")).toBe(true);
    // c1 sigue conectado: pasa el tiempo y no se elimina.
    m.reloj.avanzar(60 * 60 * 1000);
    await libre(m);
    expect(eliminadas).toBe(0);
    // Se va: 30 min después se elimina y desaparece la fila.
    m.nucleo.salir("c1", true);
    await libre(m);
    m.reloj.avanzar(30 * 60 * 1000);
    await new Promise((r) => setTimeout(r, 20));
    expect(eliminadas).toBe(1);
    // I-3: la terminada sale de memoria pero conserva su fila y su registro hasta `purgar`.
    expect(m.ctl.borrados).toBe(0);
    expect(await repo.existeCodigo("ABC234")).toBe(true);
    expect((await repo.consultarPartida("ABC234"))?.estado).toBe("terminada");
    const gestor = new GestorSalasColyseus(10, 120, repo);
    expect(await gestor.consultar("ABC234")).toMatchObject({ roomId: "", fase: "terminada" });
    expect(await gestor.consultar("ZZZ999")).toBeNull();
    expect(await repo.purgar(m.reloj.ahora() + 8 * 24 * 3600 * 1000)).toBe(1);
    expect(await gestor.consultar("ABC234")).toBeNull();
  }, 60_000);

  it("si no se puede borrar la fila, la sala se elimina igual y el fallo se registra", async () => {
    const repo = await repoMemoria();
    let eliminadas = 0;
    const m = await crearMundo({ repo, alEliminar: () => eliminadas++ });
    m.ctl.borrar = () => Promise.reject(new Error("base caída"));
    await entrarP(m, "c1", "Ana");
    m.nucleo.salir("c1", true);
    await libre(m);
    m.reloj.avanzar(30 * 60 * 1000);
    await new Promise((r) => setTimeout(r, 20));
    expect(eliminadas).toBe(1);
    expect(m.registros.some((r) => r.includes("borrar"))).toBe(true);
  });

  it("una sala eliminada no vuelve a escribir en la base (no resucita su fila)", async () => {
    const repo = await repoMemoria();
    const m = await crearMundo({ repo, alEliminar: () => undefined });
    await entrarP(m, "c1", "Ana");
    m.nucleo.salir("c1", true);
    await libre(m);
    m.reloj.avanzar(30 * 60 * 1000);
    await new Promise((r) => setTimeout(r, 20));
    const guardados = m.ctl.guardados;
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    await libre(m);
    expect(m.ctl.guardados).toBe(guardados);
  });
});

// --- Sin base de datos el núcleo se comporta como antes ---

describe("sin repositorio", () => {
  it("reanudar y cerrar funcionan sin base", async () => {
    const reloj = new RelojFalso();
    const salida = new SalidaEspia();
    const n = new NucleoSala({
      codigo: "ABC234",
      config: configDePrueba(),
      semilla: 1,
      reloj,
      salida,
    });
    await n.reanudar();
    await n.cerrar();
    expect(n.ocupado).toBe(false);
  });
});

// --- Utilidades sueltas ---

describe("utilidades de las pruebas", () => {
  it("los eventos de conexión se descartan en la comparación de corridas", () => {
    const e: GameEvent = { type: "PLAYER_CONNECTION", player: "j1", status: "away" };
    expect(sinConexion(e)).toBe(false);
  });
});

// --- Ronda de arreglo 1 de la revisión ---

/** Todo el texto que un registro podría volcar de un error (mensaje, pila, propiedades, causa). */
function volcado(e: unknown): string {
  return (
    inspect(e, { depth: 8, showHidden: true }) +
    JSON.stringify(e, Object.getOwnPropertyNames(Object(e)))
  );
}

describe("I-1: los registros no llevan datos de la partida", () => {
  it("un fallo de la base sale sin consulta, parámetros, JSON del estado ni token_hash", async () => {
    const repo = await repoMemoria();
    const m = await crearMundo({ repo });
    await entrarP(m, "c1", "Ana");
    await entrarP(m, "c2", "Beto");
    const hash = (m.ctl.ultimo as Instantanea).asientos[0]?.tokenHash as string;
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    repo.cerrar(); // la base «se cae»: el siguiente guardado falla
    m.nucleo.recibir("c2", accion(1, { type: "SET_READY", ready: true }));
    await libre(m);
    expect(m.registros.some((r) => r.includes("no se pudo guardar"))).toBe(true);
    const texto = m.errores.map(volcado).join("\n");
    expect(texto.length).toBeGreaterThan(10);
    for (const prohibido of [
      hash,
      "token_hash",
      "estado_json",
      "insert into",
      'update "',
      '"status"',
      "Ana",
      "rngState",
    ]) {
      expect(texto.toLowerCase(), prohibido).not.toContain(prohibido.toLowerCase());
    }
    expect(texto).toContain("base de datos (guardarEstado)");
  });

  it("un error de restricción (código duplicado) tampoco arrastra los parámetros", async () => {
    const repo = await repoMemoria();
    await crearMundo({ repo, codigo: "DUP222" });
    const error = await crearMundo({ repo, codigo: "DUP222" }).catch((e: unknown) => e);
    const texto = volcado(error);
    expect(texto).toContain("base de datos (crearPartida)");
    expect(texto).not.toContain("estado_json");
    expect(texto).not.toContain("DUP222");
  });
});

describe("I-2: la cola no se atasca si transmitir lanza", () => {
  it("transmitir lanza (tras guardar y tras fallar) y la sala sigue operativa, sin rechazos sin manejar", async () => {
    const sinManejar: unknown[] = [];
    const escucha = (e: unknown): void => void sinManejar.push(e);
    process.on("unhandledRejection", escucha);
    try {
      const repo = await repoMemoria();
      const m = await crearMundo({ repo });
      await entrarP(m, "c1", "Ana");
      await entrarP(m, "c2", "Beto");
      const real = m.salida.difundir.bind(m.salida);
      let lanzar = 2;
      m.salida.difundir = (...a: Parameters<typeof real>) => {
        if (lanzar-- > 0) throw new Error("salida rota");
        real(...a);
      };
      // 1) el guardado funciona y transmitir lanza
      await enviar(m, "c2", 1, { type: "SET_READY", ready: true });
      expect(m.nucleo.ocupado).toBe(false);
      expect(m.registros.some((r) => r.includes("transmitir"))).toBe(true);
      // 2) el guardado falla (se revierte) y la salida lanza al reportar
      m.ctl.fallar = 1;
      m.salida.enviar = () => {
        throw new Error("salida rota 2");
      };
      m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: false }));
      await libre(m);
      expect(m.nucleo.ocupado).toBe(false);
      // 3) todo sigue funcionando
      const bueno = m.nucleo.instantanea().seq;
      m.salida.enviar = SalidaEspia.prototype.enviar.bind(m.salida);
      await enviar(m, "c2", 3, { type: "SET_READY", ready: false });
      expect(m.nucleo.instantanea().seq).toBe(bueno + 1);
      await new Promise((r) => setTimeout(r, 20));
      expect(sinManejar).toEqual([]);
    } finally {
      process.off("unhandledRejection", escucha);
    }
  });
});

describe("I-4: versión y forma del estado guardado", () => {
  async function conPartidaEnArchivo() {
    const dir = carpetaTemporal();
    const url = `file:${join(dir, "v.sqlite")}`;
    const repo = await crearRepositorioSqlite(url);
    abiertos.push(repo);
    const mk = async (codigo: string) => {
      const m = await crearMundo({ repo, codigo });
      await entrarP(m, "c1", "Ana");
      return m;
    };
    return { url, repo, mk };
  }
  async function sql(url: string, consulta: string): Promise<void> {
    const b = await abrirBase(url);
    await b.cliente.execute(consulta);
    b.cerrar();
  }
  async function cargarCapturando(
    repo: Repositorio,
  ): Promise<{ codigos: string[]; avisos: string }> {
    const avisos: unknown[] = [];
    const original = console.error;
    console.error = (...a: unknown[]) => void avisos.push(a);
    try {
      return {
        codigos: (await repo.cargarActivas()).map((p) => p.codigo),
        avisos: JSON.stringify(avisos),
      };
    } finally {
      console.error = original;
    }
  }

  it("una fila con otra versión de estado, una malformada y una con asientos que no cuadran se omiten con aviso", async () => {
    const { url, repo, mk } = await conPartidaEnArchivo();
    await mk("BUE222");
    await mk("VER222");
    await mk("MAL222");
    await mk("ASI222");
    await sql(url, "update partidas set version_estado = 1 where codigo = 'VER222'");
    await sql(
      url,
      "update partidas set estado_json = '{\"status\":\"IN_TURN\"}' where codigo = 'MAL222'",
    );
    await sql(
      url,
      "delete from asientos where partida_id = (select id from partidas where codigo = 'ASI222')",
    );
    const { codigos, avisos } = await cargarCapturando(repo);
    expect(codigos).toEqual(["BUE222"]);
    for (const c of ["VER222", "MAL222", "ASI222"]) expect(avisos).toContain(c);
    expect(avisos).toContain("versión de estado 1");
    expect(avisos).not.toMatch(/[0-9a-f]{64}/);
  });

  it("recuperarPartidas no recibe las omitidas", async () => {
    const { url, repo, mk } = await conPartidaEnArchivo();
    await mk("BUE222");
    await mk("VER222");
    await sql(url, "update partidas set version_estado = 99 where codigo = 'VER222'");
    const vistas: string[] = [];
    const original = console.error;
    console.error = () => undefined;
    try {
      await recuperarPartidas(repo, 1_000_000, async (p) => void vistas.push(p.codigo));
    } finally {
      console.error = original;
    }
    expect(vistas).toEqual(["BUE222"]);
  });
});

describe("M-1: el primer asiento no entrega token si no se guardó", () => {
  it("guardado rechazado: se deshace el asiento y se expulsa a la conexión", async () => {
    const m = await crearMundo({ repo: await repoMemoria() });
    m.ctl.fallar = 1;
    m.salida.conectar("c1");
    const r = m.nucleo.unirse("c1", { nombre: "Ana" });
    expect(r.ok).toBe(true); // el núcleo aún no sabe el resultado: la GameRoom espera libre()
    await libre(m);
    expect(m.nucleo.conectada("c1")).toBe(false);
    expect(m.salida.expulsados).toHaveLength(1);
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual([]);
    expect(m.nucleo.resumen().jugadores).toBe(0);
    // El token que se generó ya no vale y el siguiente intento funciona.
    const token = r.ok ? r.token : "";
    const otra = await entrarP(m, "c2", "Beto", token);
    expect(otra).toMatchObject({ ok: true, player: "j1" });
    expect(otra.ok && otra.token).not.toBe(token);
  });

  it("guardado que lanza de forma síncrona: la entrada se rechaza", async () => {
    const m = await crearMundo({ repo: await repoMemoria() });
    m.ctl.guardar = () => {
      throw new Error("síncrono");
    };
    const r = m.nucleo.unirse("c1", { nombre: "Ana" });
    expect(r).toEqual({ ok: false, error: "INVALID_ACTION" });
    expect(m.nucleo.conectada("c1")).toBe(false);
    expect(m.nucleo.resumen().jugadores).toBe(0);
  });
});

describe("M-4: los cambios solo públicos no escriben filas de acciones", () => {
  it("un espectador que entra y sale, y una conexión que cae, no añaden filas a acciones", async () => {
    const dir = carpetaTemporal();
    const url = `file:${join(dir, "a.sqlite")}`;
    const repo = await crearRepositorioSqlite(url);
    abiertos.push(repo);
    const m = await crearMundo({ repo });
    await entrarP(m, "c1", "Ana");
    await enviar(m, "c1", 1, { type: "ADD_BOT" });
    const contar = async (): Promise<number> => {
      const b = await abrirBase(url);
      const r = await b.cliente.execute("select count(*) as n from acciones");
      b.cerrar();
      return Number(r.rows[0]?.["n"]);
    };
    const antes = await contar();
    const seq = m.nucleo.instantanea().seq;
    m.salida.conectar("e1");
    m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    await libre(m);
    m.nucleo.salir("e1", true);
    m.nucleo.salir("c1", false);
    await libre(m);
    expect(m.nucleo.instantanea().seq).toBeGreaterThan(seq); // sí hubo cambios (y se guardaron)
    expect(await contar()).toBe(antes);
  });
});

describe("M-5 y M-2: archivo ilegible y permisos", () => {
  it("un archivo que no es SQLite aborta el arranque con un mensaje claro y no se toca", async () => {
    const dir = carpetaTemporal();
    const archivo = join(dir, "roto.sqlite");
    const contenido = "esto no es una base de datos SQLite ".repeat(200);
    writeFileSync(archivo, contenido);
    const error = await crearRepositorioSqlite(`file:${archivo}`).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    const msg = (error as Error).message;
    expect(msg).toContain("No se pudo abrir la base de datos");
    expect(msg).toContain("no se ha modificado");
    expect(readFileSync(archivo, "utf8")).toBe(contenido);
  });

  it.skipIf(process.platform === "win32")("la carpeta se crea 0700 y el archivo 0600", async () => {
    const dir = carpetaTemporal();
    const archivo = join(dir, "datos", "p.sqlite");
    chmodSync(dir, 0o755);
    await repoArchivo(archivo);
    expect(statSync(join(dir, "datos")).mode & 0o777).toBe(0o700);
    expect(statSync(archivo).mode & 0o777).toBe(0o600);
  });
});
