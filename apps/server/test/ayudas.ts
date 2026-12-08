// Ayudas de las pruebas del núcleo: reloj falso, salida espía y fábrica de salas.
import {
  applyPreset,
  botAction,
  createRng,
  estadoDeMirada,
  type Action,
  type GameConfig,
  type GameState,
  type MensajeServidor,
} from "@territorios/shared";
import { NucleoSala } from "../src/rooms/NucleoSala";
import type { Reloj } from "../src/rooms/reloj";
import type { PlayerId } from "@territorios/shared";
import type { ConexionId, Instantanea, Motor, RepositorioSala, Salida } from "../src/rooms/tipos";

/** Reloj que avanza solo cuando la prueba lo dice. */
export class RelojFalso implements Reloj {
  #t: number;
  #pendientes: { id: number; en: number; fn: () => void }[] = [];
  #siguiente = 1;

  constructor(inicio = 1_000_000) {
    this.#t = inicio;
  }

  ahora(): number {
    return this.#t;
  }

  programar(ms: number, fn: () => void): () => void {
    const id = this.#siguiente++;
    this.#pendientes.push({ id, en: this.#t + ms, fn });
    return () => {
      this.#pendientes = this.#pendientes.filter((p) => p.id !== id);
    };
  }

  /** Avanza `ms` y ejecuta, en orden, los temporizadores que vencen. */
  avanzar(ms: number): void {
    const meta = this.#t + ms;
    for (;;) {
      const vencidos = this.#pendientes.filter((p) => p.en <= meta).sort((a, b) => a.en - b.en);
      const primero = vencidos[0];
      if (!primero) break;
      this.#pendientes = this.#pendientes.filter((p) => p.id !== primero.id);
      this.#t = Math.max(this.#t, primero.en);
      primero.fn();
    }
    this.#t = meta;
  }

  get pendientes(): number {
    return this.#pendientes.length;
  }
}

export interface Entrega {
  conn: ConexionId;
  m: MensajeServidor;
}

/** Salida que registra todo lo que el núcleo envía. */
export class SalidaEspia implements Salida {
  readonly enviados: Entrega[] = [];
  readonly expulsados: { conn: ConexionId; codigo: number; motivo: string }[] = [];
  /** Conexiones que reciben las difusiones (la prueba las registra con `conectar`). */
  readonly #conectadas = new Set<ConexionId>();
  /** Registro cronológico de llamadas (`enviar`/`difundir`/`expulsar`). */
  readonly orden: string[];

  constructor(orden: string[] = []) {
    this.orden = orden;
  }

  conectar(...conns: ConexionId[]): void {
    for (const c of conns) this.#conectadas.add(c);
  }

  desconectar(conn: ConexionId): void {
    this.#conectadas.delete(conn);
  }

  enviar(conn: ConexionId, m: MensajeServidor): void {
    this.orden.push(`enviar:${m.type}`);
    this.enviados.push({ conn, m });
  }

  difundir(m: MensajeServidor, excepto?: ConexionId): void {
    this.orden.push(`difundir:${m.type}`);
    for (const c of this.#conectadas) if (c !== excepto) this.enviados.push({ conn: c, m });
  }

  expulsar(conn: ConexionId, codigo: number, motivo: string): void {
    this.orden.push("expulsar");
    this.expulsados.push({ conn, codigo, motivo });
    this.#conectadas.delete(conn);
  }

  de(conn: ConexionId): MensajeServidor[] {
    return this.enviados.filter((e) => e.conn === conn).map((e) => e.m);
  }

  tipos(conn: ConexionId): string[] {
    return this.de(conn).map((m) => m.type);
  }

  ultimo<T extends MensajeServidor["type"]>(
    conn: ConexionId,
    tipo: T,
  ): Extract<MensajeServidor, { type: T }> | undefined {
    const xs = this.de(conn).filter(
      (m): m is Extract<MensajeServidor, { type: T }> => m.type === tipo,
    );
    return xs[xs.length - 1];
  }

  limpiar(): void {
    this.enviados.length = 0;
    this.expulsados.length = 0;
    this.orden.length = 0;
  }
}

/** Repositorio espía: guarda copias de lo que recibe. */
export class RepoEspia implements RepositorioSala {
  readonly guardados: Instantanea[] = [];
  readonly orden: string[] | undefined;
  constructor(orden?: string[]) {
    this.orden = orden;
  }
  guardar(i: Instantanea): void {
    this.orden?.push("guardar");
    this.guardados.push(structuredClone(i));
  }
  get ultimo(): Instantanea | undefined {
    return this.guardados[this.guardados.length - 1];
  }
}

export function configDePrueba(extra: Partial<GameConfig> = {}): GameConfig {
  const base: GameConfig = {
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
    allowSpectators: true,
    fogOfWar: false,
  };
  return { ...applyPreset(base, "recommended"), ...extra };
}

export interface Montaje {
  reloj: RelojFalso;
  salida: SalidaEspia;
  repo: RepoEspia;
  nucleo: NucleoSala;
}

export function montar(
  opciones: { config?: Partial<GameConfig>; semilla?: number; motor?: Motor; codigo?: string } = {},
): Montaje {
  const reloj = new RelojFalso();
  const salida = new SalidaEspia();
  const repo = new RepoEspia();
  const nucleo = new NucleoSala({
    codigo: opciones.codigo ?? "ABC234",
    config: configDePrueba(opciones.config),
    semilla: opciones.semilla ?? 42,
    reloj,
    salida,
    repo,
    ...(opciones.motor ? { motor: opciones.motor } : {}),
  });
  return { reloj, salida, repo, nucleo };
}

/** Entra un jugador y registra su conexión en la salida. */
export function entrar(m: Montaje, conn: ConexionId, nombre: string, token?: string) {
  m.salida.conectar(conn);
  return m.nucleo.unirse(conn, { nombre, ...(token ? { token } : {}) });
}

export function accion(ref: number, action: Action): unknown {
  return { type: "action", ref, action };
}

/** Busca recursivamente claves prohibidas en un valor serializable. */
export function clavesPresentes(valor: unknown, prohibidas: ReadonlySet<string>): string[] {
  const halladas: string[] = [];
  const visitar = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(visitar);
    else if (v !== null && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (prohibidas.has(k)) halladas.push(k);
        visitar(x);
      }
    }
  };
  visitar(valor);
  return halladas;
}

export type { GameState };

/**
 * Juega la partida con las jugadas del bot de cada jugador, mirando solo lo que ese jugador
 * ve (estado público + su snapshot privado), hasta `pasos` acciones o hasta que termine.
 * Devuelve cuántas acciones se enviaron.
 */
export function jugarConBots(
  m: Montaje,
  conns: Record<ConexionId, PlayerId>,
  pasos: number,
): number {
  const rng = createRng(5);
  let enviadas = 0;
  let ref = 1000;
  for (let i = 0; i < pasos * 4 && enviadas < pasos; i++) {
    const estado = m.nucleo.instantanea().estado;
    if (estado.status === "GAME_OVER") break;
    let movio = false;
    for (const [conn, player] of Object.entries(conns)) {
      const priv = m.salida.ultimo(conn, "private");
      const vista = estadoDeMirada(estado, priv?.snapshot ?? null, player);
      let a: Action;
      try {
        a = botAction(vista, player, rng);
      } catch {
        continue; // no le toca
      }
      const antes = m.nucleo.instantanea().seq;
      m.reloj.avanzar(100); // respeta el límite de tasa (D13) sin temporizadores reales
      m.nucleo.recibir(conn, accion(ref++, a));
      if (m.nucleo.instantanea().seq !== antes) {
        enviadas++;
        movio = true;
        break;
      }
    }
    if (!movio) break;
  }
  return enviadas;
}
