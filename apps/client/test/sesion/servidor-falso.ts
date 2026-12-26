// Servidor falso en memoria para probar `SesionRemota` sin red. Usa el motor y `snapshotPrivado`
// (nada de `apps/server`) y reproduce lo que el servidor real envía (SPEC-ARQ-002 §1, §6): cada
// cambio sube `seq`, `private` solo a los jugadores y antes del `events`, el espectador nunca
// recibe `private`, y los cambios solo públicos no reenvían `private`.
import {
  applyAction,
  botAction,
  createGame,
  joinLobby,
  restoreRng,
  snapshotPrivado,
  toPublicState,
  validarMensaje,
} from "@territorios/shared";
import type {
  Action,
  ErrorCode,
  GameConfig,
  GameEvent,
  GameState,
  MensajeCliente,
  MensajeServidor,
  PlayerColor,
  PlayerId,
  Rng,
} from "@territorios/shared";
import type { Conectar, Enlace, OyentesEnlace } from "../../src/net/conexion";

const COLORES: PlayerColor[] = ["red", "blue", "green", "yellow", "purple", "orange"];

export interface ClienteFalso {
  /** Asiento (`null` = espectador). */
  player: PlayerId | null;
  oyentes: OyentesEnlace | null;
  conectado: boolean;
  /** Mensajes retenidos (modo manual) o perdidos mientras no hay conexión. */
  cola: MensajeServidor[];
  /** Todo lo que se le entregó, en orden. */
  recibidos: MensajeServidor[];
  /** Lo que el cliente envió. */
  enviados: MensajeCliente[];
  /** Mensajes del servidor que se descartarán sin entregar. */
  perder: number;
}

export interface OpcionesServidorFalso {
  config: GameConfig;
  jugadores: number;
  semilla: number;
  /** Deja la sala en el lobby (sin marcar a nadie listo ni empezar). */
  enLobby?: boolean;
  /** Nombres de los jugadores (por defecto «Jugador N»). */
  nombres?: string[];
}

export class ServidorFalso {
  state: GameState;
  seq = 1;
  /** Reloj del servidor que viaja en `t`. */
  reloj = 1_000_000;
  /** Ejércitos de canje del turno (misma regla que `SesionLocal`, para comparar ayudas). */
  canjeTurno = 0;
  /** Con `true`, los mensajes del servidor quedan retenidos hasta `vaciar()`. */
  manual = false;
  readonly clientes: ClienteFalso[] = [];
  readonly errores: Extract<MensajeServidor, { type: "error" }>[] = [];
  resyncs = 0;
  /** Con `true`, las jugadas que llegan esperan a `procesar()` (para intercalar cambios ajenos). */
  retenerEntrada = false;
  private readonly entrantes: [ClienteFalso, MensajeCliente][] = [];
  /** Error que se devolverá a la próxima acción aceptada por el motor (rechazo forzado). */
  rechazarProxima: ErrorCode | null = null;

  constructor(op: OpcionesServidorFalso) {
    const ids = Array.from({ length: op.jugadores }, (_, i) => `j${i + 1}`);
    let s = createGame(
      op.config,
      ids.map((id, i) => ({ id, name: op.nombres?.[i] ?? `Jugador ${i + 1}` })),
      op.semilla,
    );
    s = {
      ...s,
      players: Object.fromEntries(
        ids.map((id, i) => [
          id,
          { ...(s.players[id] as GameState["players"][string]), color: COLORES[i] as PlayerColor },
        ]),
      ),
    };
    const aplicar = (p: PlayerId, a: Action): void => {
      const r = applyAction(s, p, a, restoreRng(s.rngState), this.reloj);
      if (!r.ok) throw new Error(`ServidorFalso: ${a.type} rechazado (${r.error})`);
      s = r.state;
    };
    if (!op.enLobby) {
      for (const id of ids.slice(1)) aplicar(id, { type: "SET_READY", ready: true });
      aplicar("j1", { type: "START_GAME" });
    }
    this.state = s;
  }

  /** Conexión en memoria de un jugador (`player`) o de un espectador (`null`). */
  puente(player: PlayerId | null): Conectar {
    return (oyentes) => {
      const c: ClienteFalso = {
        player,
        oyentes,
        conectado: true,
        cola: [],
        recibidos: [],
        enviados: [],
        perder: 0,
      };
      this.clientes.push(c);
      oyentes.estado("conectada");
      this.sincronizar(c);
      const enlace: Enlace = {
        enviar: (m) => {
          c.enviados.push(m);
          if (!c.conectado) return;
          if (this.retenerEntrada) this.entrantes.push([c, m]);
          else this.recibir(c, m);
        },
        cerrar: () => {
          c.oyentes = null;
          c.conectado = false;
        },
      };
      return enlace;
    };
  }

  // --- Entrada ---

  /** Procesa las jugadas retenidas. */
  procesar(): void {
    for (const [c, m] of this.entrantes.splice(0)) this.recibir(c, m);
  }

  private recibir(c: ClienteFalso, crudo: unknown): void {
    const v = validarMensaje(crudo);
    if (!v.ok) {
      this.error(c, v.error);
      return;
    }
    const m = v.mensaje;
    if (m.type === "resync") {
      this.resyncs++;
      this.sincronizar(c);
      return;
    }
    if (m.type === "chat") {
      const jugador = c.player !== null ? this.state.players[c.player] : undefined;
      this.chat(m.text, c.player, jugador?.name ?? "Espectador");
      return;
    }
    if (m.type !== "action") return; // «seen» y «presence» no cambian la partida
    if (c.player === null) {
      this.error(c, "INVALID_ACTION", m.ref);
      return;
    }
    if (this.rechazarProxima !== null) {
      const code = this.rechazarProxima;
      this.rechazarProxima = null;
      this.error(c, code, m.ref);
      return;
    }
    const r = applyAction(
      this.state,
      c.player,
      m.action,
      restoreRng(this.state.rngState),
      this.reloj,
    );
    if (!r.ok) {
      this.error(c, r.error, m.ref);
      return;
    }
    this.aceptar(r.state, r.events, { c, ref: m.ref });
  }

  private idChat = 0;
  /** Un mensaje del chat, difundido a todos como en el servidor real. */
  chat(texto: string, player: PlayerId | null, nombre: string): void {
    const mensaje = { id: ++this.idChat, player, nombre, texto, t: this.reloj };
    for (const c of this.clientes) this.entregar(c, { type: "chat", mensajes: [mensaje] });
  }

  /** Aplica una jugada de bot del servidor (los bots no tienen sesión) y la difunde. */
  jugarBot(p: PlayerId, rng: Rng): void {
    const accion = botAction(this.state, p, rng);
    const r = applyAction(this.state, p, accion, restoreRng(this.state.rngState), this.reloj);
    if (!r.ok) throw new Error(`ServidorFalso: bot ${p} rechazado (${r.error})`);
    this.aceptar(r.state, r.events);
  }

  private aceptar(
    estado: GameState,
    eventos: GameEvent[],
    de?: { c: ClienteFalso; ref: number },
  ): void {
    this.state = estado;
    for (const e of eventos) {
      if (e.type === "TURN_STARTED") this.canjeTurno = 0;
      else if (e.type === "CARDS_TRADED" && e.player === this.state.currentPlayer) {
        this.canjeTurno += e.armies;
      }
    }
    this.publicar(eventos, true, de);
  }

  // --- Salida ---

  private error(c: ClienteFalso, code: ErrorCode, actionRef?: number): void {
    const msg: Extract<MensajeServidor, { type: "error" }> = {
      type: "error",
      code,
      message: `error ${code}`,
      ...(actionRef !== undefined ? { actionRef } : {}),
    };
    this.errores.push(msg);
    this.enviar(c, msg);
  }

  /** Envía un mensaje a un cliente, respetando conexión, pérdidas y modo manual. */
  private enviar(c: ClienteFalso, m: MensajeServidor): void {
    if (!c.conectado) return; // lo que pasa con el cliente caído se pierde
    if (c.perder > 0) {
      c.perder--;
      return;
    }
    if (this.manual) c.cola.push(structuredClone(m));
    else this.entregar(c, m);
  }

  private entregar(c: ClienteFalso, m: MensajeServidor): void {
    const copia = structuredClone(m);
    c.recibidos.push(copia);
    c.oyentes?.mensaje(structuredClone(copia));
  }

  /** Entrega lo retenido (modo manual). */
  vaciar(c?: ClienteFalso): void {
    for (const x of c ? [c] : this.clientes) {
      const cola = x.cola.splice(0);
      for (const m of cola) this.entregar(x, m);
    }
  }

  /** `sync` y, a un jugador, su `private` (lo que recibe al entrar o al pedir `resync`). */
  sincronizar(c: ClienteFalso): void {
    this.enviar(c, {
      type: "sync",
      seq: this.seq,
      t: this.reloj,
      state: toPublicState(this.state),
      you:
        c.player === null
          ? { role: "spectator", player: null }
          : { role: "player", player: c.player },
    });
    if (c.player !== null) {
      this.enviar(c, {
        type: "private",
        seq: this.seq,
        snapshot: snapshotPrivado(this.state, c.player),
        events: [],
      });
    }
  }

  /** Sube `seq` y difunde: `private` a cada jugador (si `conPrivate`) antes del `events` de todos. */
  private publicar(
    eventos: GameEvent[],
    conPrivate: boolean,
    de?: { c: ClienteFalso; ref: number },
  ): void {
    this.seq++;
    for (const c of this.clientes) {
      if (conPrivate && c.player !== null) {
        this.enviar(c, {
          type: "private",
          seq: this.seq,
          snapshot: snapshotPrivado(this.state, c.player),
          events: [],
          ...(de?.c === c ? { ack: de.ref } : {}),
        });
      }
    }
    for (const c of this.clientes) {
      this.enviar(c, {
        type: "events",
        seq: this.seq,
        t: this.reloj,
        events: structuredClone(eventos),
        state: toPublicState(this.state),
      });
    }
  }

  /** Cambio que solo toca lo público (espectadores, conexión, plazo): no reenvía `private`. */
  mutarPublico(cambio: (s: GameState) => GameState): void {
    this.state = cambio(this.state);
    this.publicar([], false);
  }

  /** Un jugador nuevo entra al lobby (lo que hace el servidor al unirse alguien). */
  unirJugador(id: PlayerId, nombre: string): void {
    const r = joinLobby(this.state, id, nombre);
    if (!r.ok) throw new Error(`ServidorFalso: no se pudo unir a ${id} (${r.error})`);
    this.state = r.state;
    this.publicar([], false);
  }

  /** Difunde eventos públicos sin cambiar el estado (para probar el registro y los avisos). */
  inyectarEventos(eventos: GameEvent[]): void {
    this.publicar(eventos, false);
  }

  /** Mensaje de error fabricado por el servidor para un cliente. */
  inyectarError(c: ClienteFalso, code: ErrorCode, actionRef?: number): void {
    this.error(c, code, actionRef);
  }

  // --- Fallos de red ---

  /** El cliente pierde la conexión: no recibe nada hasta `volver`. */
  caer(c: ClienteFalso): void {
    c.conectado = false;
    c.oyentes?.estado("reconectando");
  }

  /** Vuelve con su token: el servidor le manda `sync` y `private`. */
  volver(c: ClienteFalso): void {
    c.conectado = true;
    c.oyentes?.estado("conectada");
    this.sincronizar(c);
  }
}
