// Qué enseña el mapa de una misión secreta: por partes (zonas, territorios, rival), lo que ya es
// tuyo, lo que falta y de quién es. Puro: no conoce React ni el mapa.
import type { EstadoMapa } from "../../../mapa/tipos";
import type { ContinenteMapa } from "../../../sesion/comun/continentes";
import type { Vista } from "../../../sesion/tipos";
import { COLORES, infoColor } from "../../colores";
import { colorDeZona } from "../zonas";

export interface ParteMision {
  id: string;
  nombre: string;
  color: string;
  hechos: number;
  total: number;
  /** Territorios que se iluminan en esta parte. */
  territorios: string[];
  /** Los que ya cuentan (llevan ✓). */
  marcados: string[];
  faltan: { id: string; nombre: string; dueno: string; color: string }[];
  /** Zona del mapa (contorno y rótulo); null si la parte no es una zona. */
  zona: string | null;
  /** «Y un continente más»: se enseña como candidata, no es obligatoria. */
  opcional?: boolean;
}

export interface MisionEnMapa {
  tipo: "zonas" | "territorios" | "fortalezas" | "rival";
  partes: ParteMision[];
}

export function misionEnMapa(vista: Vista, zonas: readonly ContinenteMapa[]): MisionEnMapa | null {
  const m = vista.mision;
  if (!m) return null;
  const { territories, players } = vista.publico;
  const nombres = new Map(zonas.flatMap((z) => z.territorios.map((t) => [t.id, t.nombre])));
  const falta = (id: string) => {
    const d = territories[id]?.owner;
    const j = d && d !== "neutral" ? players[d] : undefined;
    return {
      id,
      nombre: nombres.get(id) ?? id,
      dueno: j?.name ?? (d === "neutral" ? "neutral" : "libre"),
      color: j ? infoColor(j.color).css : "var(--neutral)",
    };
  };
  const mios = Object.keys(territories).filter((id) => territories[id]?.owner === vista.yo);
  const miColor = infoColor(players[vista.yo]?.color ?? COLORES[0]!.id).css;

  if (m.type === "conquer-continents") {
    const parte = (z: ContinenteMapa, i: number, opcional: boolean): ParteMision => {
      const ids = z.territorios.map((t) => t.id);
      const marcados = ids.filter((id) => territories[id]?.owner === vista.yo);
      return {
        id: z.id,
        nombre: z.nombre,
        color: colorDeZona(zonas, i),
        hechos: marcados.length,
        total: ids.length,
        territorios: ids,
        marcados,
        faltan: ids.filter((id) => !marcados.includes(id)).map(falta),
        zona: z.id,
        ...(opcional ? { opcional: true } : {}),
      };
    };
    const partes = m.continents.flatMap((c) => {
      const i = zonas.findIndex((z) => z.id === c);
      return i < 0 ? [] : [parte(zonas[i]!, i, false)];
    });
    if (m.plusAny) {
      // Las más adelantadas de las demás: las candidatas naturales para «un continente más».
      const avance = (z: ContinenteMapa) =>
        z.territorios.filter((t) => territories[t.id]?.owner === vista.yo).length /
        Math.max(1, z.territorios.length);
      const otras = zonas
        .map((z, i) => ({ z, i }))
        .filter(({ z }) => !m.continents.includes(z.id))
        .sort((a, b) => avance(b.z) - avance(a.z))
        .slice(0, m.plusAny);
      partes.push(...otras.map(({ z, i }) => parte(z, i, true)));
    }
    return { tipo: "zonas", partes };
  }

  if (m.type === "occupy-territories" || m.type === "occupy-fortified") {
    const fuerte = m.type === "occupy-fortified";
    const marcados = fuerte
      ? mios.filter((id) => (territories[id]?.armies ?? 0) >= m.minArmies)
      : mios;
    return {
      tipo: fuerte ? "fortalezas" : "territorios",
      partes: [
        {
          id: "todos",
          nombre: fuerte ? `Con ${m.minArmies}+ ejércitos` : "Territorios",
          color: miColor,
          hechos: marcados.length,
          total: m.count,
          territorios: mios,
          marcados,
          faltan: fuerte ? mios.filter((id) => !marcados.includes(id)).map(falta) : [],
          zona: null,
        },
      ],
    };
  }

  const rival = players[m.target];
  const suyos = Object.keys(territories).filter((id) => territories[id]?.owner === m.target);
  return {
    tipo: "rival",
    partes: [
      {
        id: "rival",
        nombre: `Territorios de ${rival?.name ?? "tu objetivo"}`,
        color: rival ? infoColor(rival.color).css : "#f4c542",
        hechos: rival?.eliminated ? 1 : 0,
        total: 1,
        territorios: suyos,
        marcados: [],
        faltan: suyos.map(falta),
        zona: null,
      },
    ],
  };
}

/** Territorios que la cámara debe encuadrar: la parte elegida o todo lo obligatorio de la misión. */
export function focoMision(info: MisionEnMapa, elegida: string | null): string[] {
  const partes = info.partes.filter((p) => elegida === null || p.id === elegida);
  const obligatorias = partes.filter((p) => !p.opcional);
  return (obligatorias.length ? obligatorias : partes).flatMap((p) => p.territorios);
}

/** El mapa en vista de misión: lo que cuenta, encendido (lo tuyo con su color y ✓); el resto, apagado. */
export function estadoMision(
  estado: EstadoMapa,
  info: MisionEnMapa,
  elegida: string | null,
): EstadoMapa {
  const visibles = info.partes.filter((p) => elegida === null || p.id === elegida);
  const parteDe = new Map(visibles.flatMap((p) => p.territorios.map((t) => [t, p] as const)));
  const r: EstadoMapa = {};
  for (const [id, e] of Object.entries(estado)) {
    const p = parteDe.get(id);
    const nuevo = { ...e };
    delete nuevo.resaltado;
    delete nuevo.marca;
    if (!p) r[id] = { ...nuevo, resaltado: "atenuado" };
    else if (p.marcados.includes(id))
      r[id] = { ...nuevo, ...(p.zona ? { relleno: p.color } : {}), marca: "✓" };
    else r[id] = nuevo;
  }
  return r;
}
