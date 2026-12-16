// Sala de Colyseus (D4): una capa delgada que traduce onAuth/onJoin/onLeave/onMessage al
// `NucleoSala` y expone la `Salida` sobre los clientes. Colyseus se usa solo como transporte
// de salas (ADR-0027): no hay `@colyseus/schema`; cada mensaje viaja con su `type` de
// Colyseus igual al `type` del mensaje (`sync`, `events`, `private`, `error`), salvo `token`,
// que solo recibe el cliente que acaba de crear un asiento.
import { randomBytes, randomUUID } from "node:crypto";
import { CloseCode, Room, ServerError, type Client } from "@colyseus/core";
import {
  MAX_PAYLOAD_BYTES,
  type GameConfig,
  type MensajeServidor,
  type Rol,
} from "@territorios/shared";
import {
  repositorioDeSala,
  type PartidaGuardada,
  type Repositorio,
} from "../persistence/repositorio";
import { NucleoSala } from "./NucleoSala";
import { relojReal, type Reloj } from "./reloj";
import { CIERRE, type ConexionId, type OpcionesUnirse, type Salida } from "./tipos";

/** Nombre con el que se registra la sala en Colyseus. */
export const NOMBRE_SALA = "partida";

/** Jugadores (hasta 10) más espectadores. */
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
  /** Base de datos de partidas; sin ella la sala vive solo en memoria. */
  repo?: Repositorio;
  /** Partida leída de la base al arrancar: la sala se reconstruye con su estado y asientos. */
  recuperada?: PartidaGuardada;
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
    const reloj = options.reloj ?? relojReal;
    const recuperada = options.recuperada;
    const id = recuperada?.id ?? randomUUID();
    this.nucleo = new NucleoSala({
      codigo: options.codigo,
      config: options.config,
      semilla: options.semilla,
      reloj,
      salida: this.#salida(),
      ...(options.repo ? { repo: repositorioDeSala(options.repo, id) } : {}),
      ...(recuperada
        ? {
            recuperada: {
              estado: recuperada.juego,
              seq: recuperada.seq,
              asientos: recuperada.asientos.map((a) => ({
                player: a.player,
                tokenHash: a.tokenHash,
                bot: a.bot,
              })),
              rngBots: recuperada.rngBots,
            },
          }
        : {}),
      // D14: lobby vacío (o partida terminada sin nadie) durante 30 min; el núcleo ya borró la fila.
      alEliminar: () => void this.disconnect(),
      ...(options.reconnectSeconds !== undefined
        ? { reconnectSeconds: options.reconnectSeconds }
        : {}),
    });
    if (options.repo && !recuperada) {
      // La fila debe existir antes del primer guardado: si falla, la sala no se crea.
      const inicial = this.nucleo.datosIniciales();
      try {
        await options.repo.crearPartida({
          id,
          codigo: options.codigo,
          juego: inicial.estado,
          rngBots: inicial.rngBots,
          ts: reloj.ahora(),
        });
      } catch (e) {
        await this.nucleo.cerrar();
        throw e;
      }
    }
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
    // Partida recuperada de la base: humanos `reconnecting`, plazos alargados y temporizadores.
    if (recuperada) await this.nucleo.reanudar();
  }

  /** Rechaza antes de que el cliente quede dentro (sala llena, partida empezada, nombre inválido…). */
  onAuth(_client: Client, options: unknown): true {
    const error = this.nucleo.comprobarUnirse(leerOpciones(options));
    if (error) throw new ServerError(CIERRE.RECHAZADA, error);
    return true;
  }

  async onJoin(client: Client, options: unknown): Promise<void> {
    const opciones = leerOpciones(options);
    // Un guardado en curso encola los cambios: se entra cuando la sala está libre.
    while (this.nucleo.ocupado) await this.nucleo.libre();
    // Si el cliente se fue mientras esperaba, `onLeave` ya pasó sin que existiera su conexión:
    // no se le abre una (quedaría colgada, ocupando un asiento o un cupo de espectador).
    if (!this.clients.getById(client.sessionId)) return;
    const r = this.nucleo.unirse(client.sessionId, opciones);
    if (!r.ok) {
      // Carrera entre onAuth y onJoin (p. ej. se llenó la sala en medio).
      client.leave(CIERRE.RECHAZADA, r.error);
      return;
    }
    // El token solo se entrega la primera vez (cuando se crea el asiento), ya guardado. Si el
    // cliente mandó un token que no reconocemos y no recibe asiento (queda como espectador), se
    // le envía `token: ""`: debe borrar el suyo.
    if ((r.rol === "player" || opciones.token !== undefined) && r.token !== opciones.token) {
      await this.nucleo.libre();
      // Si el guardado de su asiento falló, el núcleo ya lo deshizo y lo expulsó: sin token.
      if (!this.nucleo.conectada(client.sessionId)) return;
      if (!this.clients.getById(client.sessionId)) {
        // Se fue durante el guardado: se le da de baja como a cualquier desconexión.
        this.nucleo.salir(client.sessionId, false);
        return;
      }
      const m: MensajeServidor = { type: "token", token: r.token, role: r.rol, player: r.player };
      client.send(m.type, m);
    }
  }

  onLeave(client: Client, code?: number): void {
    this.nucleo.salir(client.sessionId, code === CloseCode.CONSENTED);
  }

  async onDispose(): Promise<void> {
    if (salasVivas.get(this.codigo) === this) salasVivas.delete(this.codigo);
    // Cancela plazos y reconexiones y espera al guardado en curso (la base se cierra después).
    await this.nucleo?.cerrar();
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
