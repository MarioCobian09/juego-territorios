// Recuperación al arrancar (SPEC-ARQ-001 CA-3, D10, D14): lee de la base las partidas en `lobby`
// o `curso` y le pide al servidor que cree la sala de cada una con el mismo código, estado,
// asientos y RNG de los bots. Las `terminada`/`abandonada` no se cargan.
import type { PartidaGuardada, Repositorio } from "./repositorio";

/** D14: una partida sin cambios durante 7 días se da por abandonada y se borra. */
export const RETENCION_MS = 7 * 24 * 60 * 60 * 1000;

export interface ResultadoRecuperacion {
  recuperadas: number;
  purgadas: number;
  /** Códigos de las partidas que no se pudieron reconstruir. */
  fallidas: string[];
}

/**
 * Purga lo antiguo y recrea las salas activas. `crearSala` construye la sala (la `GameRoom` llama
 * a `NucleoSala.reanudar()`: humanos `reconnecting`, plazo alargado, temporizadores). Un fallo con
 * una partida se registra y no impide recuperar las demás ni arrancar.
 */
export async function recuperarPartidas(
  repo: Repositorio,
  ahora: number,
  crearSala: (p: PartidaGuardada) => Promise<void>,
  registro: (mensaje: string, error: unknown) => void = (m, e) => console.error(m, e),
): Promise<ResultadoRecuperacion> {
  const purgadas = await repo.purgar(ahora - RETENCION_MS);
  const fallidas: string[] = [];
  let recuperadas = 0;
  for (const p of await repo.cargarActivas()) {
    try {
      await crearSala(p);
      recuperadas++;
    } catch (e) {
      fallidas.push(p.codigo);
      registro(`[recuperar] no se pudo recuperar la sala ${p.codigo}`, e);
    }
  }
  return { recuperadas, purgadas, fallidas };
}
