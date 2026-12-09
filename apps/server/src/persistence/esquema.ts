// Esquema de la base (SQLite con Drizzle; ADR-0008, ADR-0027). Cuando se despliegue en la nube
// se escribe el equivalente con `drizzle-orm/pg-core` y se implementa otro `Repositorio`: el
// resto del servidor solo conoce la interfaz de `repositorio.ts`.
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Versión del formato de `estado_json`. Debe subir junto con `ESQUEMA_MOTOR` del cliente
 * (`apps/client/src/almacen/almacen.ts`) cuando cambie la forma del `GameState`.
 */
export const ESQUEMA_ESTADO = 2;

/** Estados de una partida guardada. */
export const ESTADOS_PARTIDA = ["lobby", "curso", "terminada", "abandonada"] as const;
export type EstadoPartida = (typeof ESTADOS_PARTIDA)[number];

/** Una fila por sala: su último estado completo (incluido `rngState`) y el RNG de los bots. */
export const partidas = sqliteTable(
  "partidas",
  {
    id: text("id").primaryKey(),
    codigo: text("codigo").notNull().unique(),
    estado: text("estado", { enum: ESTADOS_PARTIDA }).notNull(),
    seq: integer("seq").notNull(),
    estadoJson: text("estado_json").notNull(),
    /** Esquema del estado guardado (`ESQUEMA_ESTADO`): una fila de otra versión no se recupera. */
    versionEstado: integer("version_estado").notNull().default(0),
    /** Estado del RNG de los bots (JSON `[a, b, c, d]`). */
    rngBots: text("rng_bots").notNull(),
    creada: integer("creada").notNull(),
    actualizada: integer("actualizada").notNull(),
  },
  (t) => [index("partidas_actualizada").on(t.actualizada)],
);

/** Asientos: el token solo se guarda con hash (SHA-256). Los bots no tienen token. */
export const asientos = sqliteTable(
  "asientos",
  {
    partidaId: text("partida_id")
      .notNull()
      .references(() => partidas.id, { onDelete: "cascade" }),
    playerId: text("player_id").notNull(),
    nombre: text("nombre").notNull(),
    tokenHash: text("token_hash"),
    esBot: integer("es_bot", { mode: "boolean" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.partidaId, t.playerId] })],
);

/** Registro de acciones (y cambios del servidor) para repeticiones (Fase 4). */
export const acciones = sqliteTable(
  "acciones",
  {
    partidaId: text("partida_id")
      .notNull()
      .references(() => partidas.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    jugador: text("jugador").notNull(),
    accion: text("accion").notNull(),
    eventos: text("eventos").notNull(),
    ts: integer("ts").notNull(),
  },
  (t) => [primaryKey({ columns: [t.partidaId, t.seq] })],
);
