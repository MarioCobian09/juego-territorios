// Apertura de la base SQLite (libsql, ADR-0027) y aplicación de las migraciones de `drizzle/`.
// Es lo único que conoce el driver: para pasar a PostgreSQL se cambia este archivo y el esquema.
import { mkdirSync } from "node:fs";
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
  if (archivo !== null) mkdirSync(dirname(archivo), { recursive: true });
  const cliente = createClient({ url });
  try {
    await cliente.execute("PRAGMA foreign_keys = ON");
    const db = drizzle(cliente, { schema: esquema });
    await migrar(db, carpetaMigraciones);
    return { db, cliente, cerrar: () => cliente.close() };
  } catch (e) {
    cliente.close();
    throw e;
  }
}
