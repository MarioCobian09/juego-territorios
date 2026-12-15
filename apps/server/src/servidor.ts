// Arranque del servidor: Colyseus (WebSocket) y la API de Express en un solo puerto.
import type { AddressInfo } from "node:net";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { MAX_PAYLOAD_BYTES } from "@territorios/shared";
import { crearApp } from "./http/app";
import { limitarMatchmake } from "./http/limiteMatchmake";
import { GestorSalasColyseus } from "./http/salas";
import { GameRoom, NOMBRE_SALA } from "./rooms/GameRoom";
import { crearRepositorioSqlite, type Repositorio } from "./persistence/repositorio";
import { RETENCION_MS, recuperarPartidas } from "./persistence/recuperar";

/** D14: además de al arrancar, se purga cada 24 h. */
const PURGA_CADA_MS = 24 * 60 * 60 * 1000;

export interface OpcionesServidor {
  puerto: number;
  maxSalas: number;
  /** Segundos de reconexión (`RECONNECT_SECONDS`); 120 si no se da. */
  reconnectSeconds?: number;
  /**
   * URL de la base (`file:./data/dev.sqlite` o `:memory:`) o un repositorio ya abierto. Sin ella
   * las salas viven solo en memoria. Al arrancar se aplican las migraciones, se purga lo antiguo
   * y se recuperan las partidas en `lobby` y `curso`.
   */
  base?: string | Repositorio;
  /** Carpeta del cliente compilado; si se da, el mismo puerto sirve los estáticos. */
  carpetaCliente?: string;
  /** `PUBLIC_URL`: se inyecta en `index.html` para el enlace de invitación. */
  publicUrl?: string;
  /** Dirección donde escuchar; sin ella, todas las interfaces. */
  host?: string;
  /** Saltos de proxy de confianza (`TRUST_PROXY`); 0 por defecto. */
  trustProxy?: number;
  /** Instala los manejadores de SIGINT/SIGTERM de Colyseus (apagado ordenado). */
  senales?: boolean;
}

export interface ServidorEnMarcha {
  /** Puerto real (útil cuando se pidió el 0). */
  puerto: number;
  /** Dirección en la que se escucha. */
  host: string;
  cerrar(): Promise<void>;
}

export async function iniciarServidor(o: OpcionesServidor): Promise<ServidorEnMarcha> {
  // Arranque ordenado: abrir la base (migra), recuperar las partidas, y solo entonces escuchar.
  const repo = typeof o.base === "string" ? await crearRepositorioSqlite(o.base) : o.base;
  const propia = typeof o.base === "string";
  const gestor = new GestorSalasColyseus(o.maxSalas, o.reconnectSeconds, repo);
  // Tolerancia al latido: con datos móviles o el túnel, un tirón de varios segundos no debe sacar a nadie
  // (por defecto Colyseus corta a los 6–9 s; aquí a los ~35 s sin respuesta).
  const transport = new WebSocketTransport({
    maxPayload: MAX_PAYLOAD_BYTES,
    pingInterval: 5000,
    pingMaxRetries: 7,
  });
  const server = new Server({
    transport,
    greet: false,
    gracefullyShutdown: o.senales ?? false,
    express: (app) => {
      // El `app` de Colyseus es el que responde: sin `X-Powered-By`.
      app.disable("x-powered-by");
      app.use(
        crearApp(gestor, {
          trustProxy: o.trustProxy ?? 0,
          ...(o.carpetaCliente ? { carpetaCliente: o.carpetaCliente } : {}),
          ...(o.publicUrl ? { publicUrl: o.publicUrl } : {}),
        }),
      );
    },
  });
  server.define(NOMBRE_SALA, GameRoom);
  // Colyseus cierra las salas (`onDispose` espera a su guardado en curso) y después se cierra la base.
  // La purga de partidas antiguas (D14) corre al arrancar y cada 24 h; se detiene al cerrar.
  let purga: ReturnType<typeof setInterval> | null = null;
  const detenerPurga = (): void => {
    if (purga !== null) clearInterval(purga);
    purga = null;
  };
  const cerrarBase = (): void => {
    detenerPurga();
    if (propia) repo?.cerrar();
  };
  server.onShutdown(cerrarBase);
  try {
    // El `matchMaker` de Colyseus solo admite crear salas tras `listen`: se recupera enseguida,
    // antes de devolver el control a quien arranca el servidor.
    await server.listen(o.puerto, o.host);
    if (transport.server) limitarMatchmake(transport.server, { trustProxy: o.trustProxy ?? 0 });
    if (repo) {
      purga = setInterval(() => {
        repo.purgar(Date.now() - RETENCION_MS).catch((e: unknown) => {
          console.error("[purga] no se pudo purgar", e);
        });
      }, PURGA_CADA_MS);
      purga.unref();
      const r = await recuperarPartidas(repo, Date.now(), (p) => gestor.recuperar(p));
      if (r.recuperadas + r.purgadas + r.fallidas.length > 0) {
        console.log(
          `Partidas recuperadas: ${r.recuperadas}; purgadas: ${r.purgadas}; con error: ${r.fallidas.length}`,
        );
      }
    }
  } catch (e) {
    cerrarBase();
    throw e;
  }
  const direccion = transport.server?.address() as AddressInfo | null | undefined;
  const puerto = direccion?.port ?? o.puerto;
  return {
    puerto,
    host: direccion?.address ?? o.host ?? "",
    // `gracefullyShutdown` elimina las salas y después llama a `onShutdown` (cierra la base).
    cerrar: () => server.gracefullyShutdown(false),
  };
}
