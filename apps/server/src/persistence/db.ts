// Apertura de la base SQLite (libsql, ADR-0027) y aplicación de las migraciones de `drizzle/`.
// Es lo único que conoce el driver: para pasar a PostgreSQL se cambia este archivo y el esquema.
import { chmodSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as esquema from "./esquema";

export type Base = LibSQLDatabase<typeof esquema>;

export interface BaseAbierta {
  db: Base;
  cliente: Client;
  cerrar(): void;
}

/** Carpeta de las migraciones generadas por drizzle-kit. */
export const CARPETA_MIGRACIONES = fileURLToPath(new URL("../../drizzle", import.meta.url));

/** Archivo de un `file:` (relativo al directorio de trabajo), o `null` si no es un archivo. */
function archivoDe(url: string): string | null {
  if (url === ":memory:" || !url.startsWith("file:")) return null;
  const ruta = url.slice("file:".length).split("?")[0] ?? "";
  return ruta === "" || ruta === ":memory:" ? null : ruta;
}

/** Aplica las migraciones pendientes (idempotente: llamarla dos veces no falla). */
export async function migrar(db: Base, carpeta: string = CARPETA_MIGRACIONES): Promise<void> {
  await migrate(db, { migrationsFolder: carpeta });
}

/**
 * Abre la base en `url` (`file:./data/dev.sqlite` o `:memory:`), crea la carpeta del archivo si
 * falta y aplica las migraciones.
 */
export async function abrirBase(
  url: string,
  carpetaMigraciones: string = CARPETA_MIGRACIONES,
): Promise<BaseAbierta> {
  const archivo = archivoDe(url);
  // Carpeta solo del usuario (0o700); en Windows el modo se ignora.
  if (archivo !== null) mkdirSync(dirname(archivo), { recursive: true, mode: 0o700 });
  let cliente: Client | null = null;
  try {
    cliente = createClient({ url });
    await cliente.execute("PRAGMA foreign_keys = ON");
    const db = drizzle(cliente, { schema: esquema });
    await migrar(db, carpetaMigraciones);
    // Archivo solo del usuario (0o600); puede fallar en Windows y no importa.
    if (archivo !== null) {
      try {
        chmodSync(archivo, 0o600);
      } catch {
        /* sin permisos POSIX */
      }
    }
    const abierto = cliente;
    return { db, cliente, cerrar: () => abierto.close() };
  } catch (e) {
    cliente?.close();
    // Nunca se pisa un archivo ilegible: se aborta con un mensaje claro y se deja tal cual.
    const detalle = e instanceof Error ? (e.cause instanceof Error ? e.cause : e).message : "";
    // Sin `cause`: el error original de Drizzle lleva la consulta y sus parámetros (I-1).
    // eslint-disable-next-line preserve-caught-error
    throw new Error(
      `No se pudo abrir la base de datos ${archivo ?? url}: ${detalle.split("\n")[0]?.slice(0, 200) ?? ""}. ` +
        "El archivo no se ha modificado; revísalo, restaura una copia o cambia DATABASE_URL.",
    );
  }
}
