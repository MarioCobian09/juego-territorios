// Arranque del servidor: Colyseus (WebSocket) y la API de Express en un solo puerto.
import type { AddressInfo } from "node:net";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { MAX_PAYLOAD_BYTES } from "@territorios/shared";
import { crearApp } from "./http/app";
import { GestorSalasColyseus } from "./http/salas";
import { GameRoom, NOMBRE_SALA } from "./rooms/GameRoom";

export interface OpcionesServidor {
  puerto: number;
  maxSalas: number;
  /** Segundos de reconexión (`RECONNECT_SECONDS`); 120 si no se da. */
  reconnectSeconds?: number;
  /** Instala los manejadores de SIGINT/SIGTERM de Colyseus (apagado ordenado). */
  senales?: boolean;
}

export interface ServidorEnMarcha {
  /** Puerto real (útil cuando se pidió el 0). */
  puerto: number;
  cerrar(): Promise<void>;
}

export async function iniciarServidor(o: OpcionesServidor): Promise<ServidorEnMarcha> {
  const gestor = new GestorSalasColyseus(o.maxSalas, o.reconnectSeconds);
  const transport = new WebSocketTransport({ maxPayload: MAX_PAYLOAD_BYTES });
  const server = new Server({
    transport,
    greet: false,
    gracefullyShutdown: o.senales ?? false,
    express: (app) => {
      app.use(crearApp(gestor));
    },
  });
  server.define(NOMBRE_SALA, GameRoom);
  await server.listen(o.puerto);
  const direccion = transport.server?.address() as AddressInfo | null | undefined;
  const puerto = direccion?.port ?? o.puerto;
  return {
    puerto,
    cerrar: () => server.gracefullyShutdown(false),
  };
}
