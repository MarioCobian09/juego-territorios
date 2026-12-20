// API HTTP del servidor (`apps/server/README.md`): crear una sala y resolver su código.
import type { GameEvent } from "@territorios/shared";
import { urlServidorActual } from "./url";

export interface ResumenSala {
  /** Identificador interno de Colyseus (vacío si la partida terminó y ya no está en memoria). */
  roomId: string;
  fase: "lobby" | "en-curso" | "terminada";
  jugadores: number;
  maxPlayers: number;
  admiteEspectadores: boolean;
}

/** Fallo al hablar con el servidor, con un texto que se puede mostrar tal cual. */
export class ErrorApi extends Error {
  constructor(
    readonly tipo: "red" | "limite" | "llena" | "respuesta",
    mensaje: string,
    readonly estado?: number,
  ) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

export interface OpcionesApi {
  /** Origen del servidor (por defecto, el de la página: `urlServidor`). */
  base?: string;
  /** `fetch` inyectable (pruebas). */
  fetch?: typeof fetch;
}

async function pedir(ruta: string, init: RequestInit, op: OpcionesApi): Promise<Response> {
  const base = op.base ?? urlServidorActual();
  const f = op.fetch ?? fetch;
  try {
    return await f(`${base}${ruta}`, init);
  } catch {
    throw new ErrorApi("red", "No se pudo conectar con el servidor.");
  }
}

const esObjeto = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

async function json(r: Response): Promise<unknown> {
  try {
    return await r.json();
  } catch {
    throw new ErrorApi("respuesta", "El servidor respondió algo que no se entiende.", r.status);
  }
}

/** Crea una sala nueva y devuelve su código (`POST /api/salas`). */
export async function crearSala(op: OpcionesApi = {}): Promise<{ codigo: string }> {
  const r = await pedir("/api/salas", { method: "POST" }, op);
  if (r.status === 429) {
    const espera = Number(r.headers.get("Retry-After"));
    throw new ErrorApi(
      "limite",
      Number.isFinite(espera) && espera > 0
        ? `Has creado demasiadas salas. Inténtalo de nuevo en ${Math.ceil(espera)} s.`
        : "Has creado demasiadas salas. Inténtalo de nuevo en unos minutos.",
      429,
    );
  }
  if (r.status === 503) {
    throw new ErrorApi(
      "llena",
      "El servidor tiene demasiadas salas abiertas. Inténtalo de nuevo más tarde.",
      503,
    );
  }
  if (r.status !== 201) {
    throw new ErrorApi("respuesta", "No se pudo crear la sala.", r.status);
  }
  const cuerpo = await json(r);
  if (!esObjeto(cuerpo) || typeof cuerpo.codigo !== "string" || cuerpo.codigo === "") {
    throw new ErrorApi("respuesta", "El servidor respondió algo que no se entiende.", r.status);
  }
  return { codigo: cuerpo.codigo };
}

/** Resuelve un código de sala (`GET /api/salas/:codigo`); `null` si no existe. */
export async function consultarSala(
  codigo: string,
  op: OpcionesApi = {},
): Promise<ResumenSala | null> {
  const limpio = codigo.trim().toUpperCase();
  const r = await pedir(`/api/salas/${encodeURIComponent(limpio)}`, { method: "GET" }, op);
  if (r.status === 404) return null;
  if (r.status !== 200) {
    throw new ErrorApi("respuesta", "No se pudo consultar la sala.", r.status);
  }
  const c = await json(r);
  const fases = ["lobby", "en-curso", "terminada"];
  if (
    !esObjeto(c) ||
    typeof c.roomId !== "string" ||
    typeof c.fase !== "string" ||
    !fases.includes(c.fase) ||
    typeof c.jugadores !== "number" ||
    typeof c.maxPlayers !== "number" ||
    typeof c.admiteEspectadores !== "boolean"
  ) {
    throw new ErrorApi("respuesta", "El servidor respondió algo que no se entiende.", r.status);
  }
  return {
    roomId: c.roomId,
    fase: c.fase as ResumenSala["fase"],
    jugadores: c.jugadores,
    maxPlayers: c.maxPlayers,
    admiteEspectadores: c.admiteEspectadores,
  };
}

/** Todos los eventos públicos de una partida terminada (`GET /api/salas/:codigo/cronica`); null si no hay. */
export async function pedirCronica(
  codigo: string,
  op: OpcionesApi = {},
  /** Token de mi asiento: con él se puede pedir también la de la partida en curso. */
  token?: string,
): Promise<GameEvent[] | null> {
  const r = await pedir(
    `/api/salas/${encodeURIComponent(codigo)}/cronica`,
    { method: "GET", ...(token ? { headers: { "x-asiento": token } } : {}) },
    op,
  );
  if (r.status !== 200) return null;
  const c = await json(r);
  return esObjeto(c) && Array.isArray(c.eventos) ? (c.eventos as GameEvent[]) : null;
}
