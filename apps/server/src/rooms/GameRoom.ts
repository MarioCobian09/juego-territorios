// Sala de Colyseus (D4): una capa delgada que traduce onAuth/onJoin/onLeave/onMessage al
// `NucleoSala` y expone la `Salida` sobre los clientes. Colyseus se usa solo como transporte
// de salas (ADR-0027): no hay `@colyseus/schema`; cada mensaje viaja con su `type` de
// Colyseus igual al `type` del mensaje (`sync`, `events`, `private`, `error`), salvo `token`,
// que solo recibe el cliente que acaba de crear un asiento.
import { randomBytes } from "node:crypto";
import { CloseCode, Room, ServerError, type Client } from "@colyseus/core";
import {
  MAX_PAYLOAD_BYTES,
  type GameConfig,
  type MensajeServidor,
  type Rol,
} from "@territorios/shared";
import { NucleoSala } from "./NucleoSala";
import { relojReal, type Reloj } from "./reloj";
import { CIERRE, type ConexionId, type OpcionesUnirse, type Salida } from "./tipos";

/** Nombre con el que se registra la sala en Colyseus. */
export const NOMBRE_SALA = "partida";

/** Jugadores (6) más espectadores. */
export const MAX_CLIENTES_SALA = 40;

/**
 * Secreto de este proceso: solo el servidor puede crear salas (por `POST /api/salas`). Sin él,
 * cualquiera podría saltarse límites usando el endpoint de emparejamiento de Colyseus.
 */
export const CLAVE_CREACION = randomBytes(16).toString("hex");

/** Opciones con las que se crea una sala. */
export interface OpcionesCreacion {
  clave: string;
  codigo: string;
  semilla: number;
  config: GameConfig;
  /** Segundos de reconexión (`RECONNECT_SECONDS`); 120 si no se da. */
  reconnectSeconds?: number;
  /** Solo pruebas: reloj propio. */
  reloj?: Reloj;
}

/** Salas vivas de este proceso, por código. */
export const salasVivas = new Map<string, GameRoom>();

/** Extrae, solo si son cadenas, las opciones de entrada que manda el cliente. */
function leerOpciones(options: unknown): OpcionesUnirse {
  const o = (typeof options === "object" && options !== null ? options : {}) as Record<
    string,
    unknown
  >;
  const resultado: OpcionesUnirse = { nombre: typeof o["nombre"] === "string" ? o["nombre"] : "" };
  if (typeof o["token"] === "string") resultado.token = o["token"];
  if (o["rol"] === "player" || o["rol"] === "spectator") resultado.rol = o["rol"] as Rol;
  return resultado;
}

export class GameRoom extends Room {
  maxClients = MAX_CLIENTES_SALA;
  // La retención (lobbies vacíos, partidas abandonadas) la gestiona la persistencia (D14).
  autoDispose = false;
  nucleo!: NucleoSala;
  codigo = "";

  async onCreate(options: OpcionesCreacion): Promise<void> {
    if (options?.clave !== CLAVE_CREACION) {
      throw new ServerError(CIERRE.RECHAZADA, "Las salas solo se crean con POST /api/salas");
    }
    this.codigo = options.codigo;
    this.nucleo = new NucleoSala({
      codigo: options.codigo,
      config: options.config,
      semilla: options.semilla,
      reloj: options.reloj ?? relojReal,
      salida: this.#salida(),
      // D14: lobby sin jugadores conectados durante 30 min.
      alEliminar: () => void this.disconnect(),
      ...(options.reconnectSeconds !== undefined
        ? { reconnectSeconds: options.reconnectSeconds }
        : {}),
    });
    salasVivas.set(this.codigo, this);
    // Privada: el emparejamiento público (join/joinOrCreate sin roomId) no la ve ni la une.
    await this.setPrivate(true);

    // Un solo canal de entrada: el `type` real del mensaje va dentro del cuerpo.
    this.onMessage("*", (client, _type, mensaje) => {
      try {
        this.nucleo.recibir(client.sessionId, mensaje);
      } catch (e) {
        console.error(`[sala ${this.codigo}] fallo al procesar un mensaje`, e);
      }
    });
  }

  /** Rechaza antes de que el cliente quede dentro (sala llena, partida empezada, nombre inválido…). */
  onAuth(_client: Client, options: unknown): true {
    const error = this.nucleo.comprobarUnirse(leerOpciones(options));
    if (error) throw new ServerError(CIERRE.RECHAZADA, error);
    return true;
  }

  onJoin(client: Client, options: unknown): void {
    const opciones = leerOpciones(options);
    const r = this.nucleo.unirse(client.sessionId, opciones);
    if (!r.ok) {
      // Carrera entre onAuth y onJoin (p. ej. se llenó la sala en medio).
      client.leave(CIERRE.RECHAZADA, r.error);
      return;
    }
    // El token solo se entrega la primera vez (cuando se crea el asiento).
    if (r.rol === "player" && r.token !== opciones.token) {
      const m: MensajeServidor = { type: "token", token: r.token, role: r.rol, player: r.player };
      client.send(m.type, m);
    }
  }

  onLeave(client: Client, code?: number): void {
    this.nucleo.salir(client.sessionId, code === CloseCode.CONSENTED);
  }

  onDispose(): void {
    if (salasVivas.get(this.codigo) === this) salasVivas.delete(this.codigo);
  }

  #salida(): Salida {
    const cliente = (conn: ConexionId): Client | undefined => this.clients.getById(conn);
    return {
      enviar: (conn, m: MensajeServidor) => cliente(conn)?.send(m.type, m),
      difundir: (m: MensajeServidor, excepto?: ConexionId) => {
        const c = excepto === undefined ? undefined : cliente(excepto);
        this.broadcast(m.type, m, c ? { except: c } : undefined);
      },
      expulsar: (conn, codigo, motivo) => cliente(conn)?.leave(codigo, motivo),
    };
  }
}

/** Límite de tamaño del transporte: el mismo del protocolo. */
export const MAX_PAYLOAD_TRANSPORTE = MAX_PAYLOAD_BYTES;
