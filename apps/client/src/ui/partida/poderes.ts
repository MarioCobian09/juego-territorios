// Los poderes del mapa (ADR-0043, ADR-0049) vistos por un jugador: qué lugares tiene, si puede usarlos
// ahora y, si no, por qué (ADR-0048). Es puro: lo usan los botones, el mapa y las explicaciones.
import type { TerritoryId } from "@territorios/shared";
import { destinosAtaque, exigeCanje } from "../../flujo/paso";
import type { Lugar } from "../../mapa/base3d";
import { PRODUCCION_FABRICA, estaBlindado, frenaMisiles } from "../../sesion/comun/lugares";
import type { Vista } from "../../sesion/tipos";
import { LUGAR, lugarEn, vaPorMar } from "./dinamicasMapa";

/** Los que se usan eligiendo un objetivo en el mapa, y los que funcionan solos. */
export type PoderUsable = "misil" | "escudo" | "puerto";
export type NombrePoder = PoderUsable | "fabrica" | "aeropuerto" | "antimisiles";

export interface Poder {
  nombre: NombrePoder;
  /**
   * `listo`: se puede usar ya. `recarga`: falta algún turno. `activo`: ya puesto. `espera`: ahora no.
   * `siempre`: funciona solo.
   */
  estado: "listo" | "recarga" | "activo" | "espera" | "siempre";
  /** Los lugares que lo dan. */
  lugares: readonly TerritoryId[];
  /** De esos, los que pueden usarse ahora: cada uno es un misil o un escudo. */
  listos: readonly TerritoryId[];
  /** Territorios que se pueden elegir ahora (vacío si no está listo). */
  objetivos: readonly TerritoryId[];
  /** Qué pasa con él ahora mismo, en una frase. */
  motivo: string;
  /** Turnos propios que faltan para tenerlo. */
  turnos?: number;
  /** Los territorios protegidos por el escudo. */
  protege?: readonly TerritoryId[];
}

/** El poder que da cada lugar. */
export const PODER_DE: Record<Lugar, NombrePoder> = {
  arsenal: "misil",
  fortaleza: "escudo",
  puerto: "puerto",
  fabrica: "fabrica",
  aeropuerto: "aeropuerto",
  radar: "antimisiles",
};

export const TITULO: Record<NombrePoder, string> = {
  misil: "Misil",
  escudo: "Escudo",
  puerto: "Puerto",
  fabrica: "Fábrica",
  aeropuerto: "Aeropuerto",
  antimisiles: "Antimisiles",
};

/** Cómo se llama cada lugar. */
export const NOMBRE_LUGAR: Record<Lugar, string> = {
  arsenal: "Arsenal",
  fortaleza: "Fortaleza",
  puerto: "Puerto",
  fabrica: "Fábrica",
  aeropuerto: "Aeropuerto",
  radar: "Antimisiles",
};

/** Qué hace cada uno y cada cuánto: se lee al conseguirlo y al tocar el lugar en el mapa. */
export const EXPLICACION: Record<NombrePoder, string> = {
  misil:
    "Quita la mitad de los ejércitos a un enemigo vecino. Un turno sí y otro no; si no lo usas, lo guardas.",
  escudo:
    "Protege un territorio: nadie puede atacarlo ni lanzarle misiles hasta el próximo turno de su dueño. Un turno sí y otro no.",
  puerto:
    "Desde aquí se ataca cualquier costa. Solo una distinta por turno, las veces que quieras.",
  fabrica: `Da ${PRODUCCION_FABRICA} ejércitos al empezar cada turno de su dueño.`,
  aeropuerto:
    "Al mover tropas, desde aquí llegan a cualquier territorio propio, y desde cualquiera llegan aquí.",
  antimisiles: "Aquí y en los territorios vecinos del mismo dueño no puede caer ningún misil.",
};

/** Lo mismo en tres o cuatro palabras, para la presentación. */
export const EN_BREVE: Record<NombrePoder, string> = {
  misil: "Lanza un misil",
  escudo: "Protege un territorio",
  puerto: "Ataca cualquier costa",
  fabrica: `+${PRODUCCION_FABRICA} ejércitos por turno`,
  aeropuerto: "Lleva tropas lejos",
  antimisiles: "Frena los misiles",
};

/** Lo que se lee mientras se elige dónde usarlo. */
export const AL_APUNTAR: Record<PoderUsable, string> = {
  misil: "Elige a quién quitarle la mitad",
  escudo: "Elige cuál proteger hasta tu próximo turno",
  puerto: "Elige la costa que atacas",
};

const EN_TU_TURNO = "Podrás usarlo en tu turno.";
const recargando = (turnos: number, que: string) =>
  turnos === 1 ? `${que} en tu próximo turno.` : `Recargando: ${que.toLowerCase()} en 2 turnos.`;

export const usable = (n: NombrePoder): n is PoderUsable =>
  n === "misil" || n === "escudo" || n === "puerto";

/** Desde cuál de los puertos propios se ataca esa costa: el que más ejércitos tiene. */
export function puertoHacia(vista: Vista, objetivo: TerritoryId): TerritoryId | null {
  const { places = {} } = vista.publico.dynamics ?? {};
  const sirven = Object.keys(places).filter(
    (p) =>
      places[p] === "port" &&
      vaPorMar(vista, p, objetivo) &&
      destinosAtaque(vista, p).includes(objetivo),
  );
  const tropa = (t: TerritoryId) => vista.publico.territories[t]?.armies ?? 0;
  return sirven.sort((a, b) => tropa(b) - tropa(a))[0] ?? null;
}

/** Los poderes de quien mira, en orden fijo. Vacío sin dinámicas, en la preparación o como espectador. */
export function poderesDe(vista: Vista, nombre: (t: TerritoryId) => string): Poder[] {
  const { dynamics: d, territories, status, phase, currentPlayer } = vista.publico;
  const yo = vista.yo;
  const jugador = vista.publico.players[yo];
  if (!d || status !== "IN_TURN" || !jugador || jugador.eliminated) return [];
  const de = (tipo: "BOMB" | "SHIELD") =>
    vista.acciones.flatMap((a) => (a.type === tipo ? [a.territory] : []));
  const ocupado =
    vista.publico.pendingConquestMove !== null ||
    vista.publico.pendingDefense !== null ||
    exigeCanje(vista);
  /** Por qué no se puede usar en este momento aunque se tenga (null: no es por el momento). */
  const ahoraNo =
    currentPlayer !== yo ? EN_TU_TURNO : ocupado ? "Primero termina lo que tienes a medias." : null;
  const mios = (lugar: Lugar) =>
    Object.entries(d.places).flatMap(([t, tipo]) =>
      LUGAR[tipo] === lugar && territories[t]?.owner === yo ? [t] : [],
    );
  const faltan = (lugares: readonly TerritoryId[]) =>
    lugares.some((t) => !d.resting.includes(t)) ? 1 : 2;
  const poderes: Poder[] = [];

  const arsenales = mios("arsenal");
  if (arsenales.length > 0) {
    const listos = arsenales.filter((t) => d.loaded.includes(t));
    const objetivos = listos.length > 0 ? de("BOMB") : [];
    const base = { nombre: "misil" as const, lugares: arsenales, listos, objetivos };
    if (listos.length === 0) {
      const turnos = faltan(arsenales);
      poderes.push({
        ...base,
        estado: "recarga",
        turnos,
        motivo: recargando(turnos, "Tendrás el misil"),
      });
    } else if (objetivos.length > 0) {
      poderes.push({ ...base, estado: "listo", motivo: AL_APUNTAR.misil });
    } else {
      poderes.push({
        ...base,
        estado: "espera",
        motivo:
          ahoraNo ??
          (phase === "FORTIFY"
            ? "Se usa en refuerzo o ataque. Lo guardas para tu próximo turno."
            : "Ningún enemigo vecino está a tiro: necesita 2 ejércitos o más y no estar protegido."),
      });
    }
  }

  const fortalezas = mios("fortaleza");
  if (fortalezas.length > 0) {
    const listos = fortalezas.filter((t) => d.loaded.includes(t));
    const objetivos = listos.length > 0 ? de("SHIELD") : [];
    const protege = fortalezas.flatMap((t) => d.shields[t] ?? []);
    const base = {
      nombre: "escudo" as const,
      lugares: fortalezas,
      listos,
      objetivos,
      ...(protege.length > 0 ? { protege } : {}),
    };
    if (objetivos.length > 0) {
      poderes.push({ ...base, estado: "listo", motivo: AL_APUNTAR.escudo });
    } else if (protege.length > 0) {
      const que = protege.length === 1 ? nombre(protege[0] ?? "") : `${protege.length} territorios`;
      poderes.push({
        ...base,
        estado: "activo",
        motivo: `Nadie puede atacar ${que} hasta tu próximo turno.`,
      });
    } else if (listos.length > 0) {
      poderes.push({ ...base, estado: "espera", motivo: ahoraNo ?? EN_TU_TURNO });
    } else {
      const turnos = faltan(fortalezas);
      poderes.push({
        ...base,
        estado: "recarga",
        turnos,
        motivo: recargando(turnos, "Tendrás el escudo"),
      });
    }
  }

  const puertos = mios("puerto");
  if (puertos.length > 0) {
    const objetivos = [
      ...new Set(
        puertos.flatMap((p) => destinosAtaque(vista, p).filter((t) => vaPorMar(vista, p, t))),
      ),
    ];
    const elegidas = puertos.flatMap((p) => d.portTargets[p] ?? []);
    const base = { nombre: "puerto" as const, lugares: puertos, listos: [], objetivos };
    const sinTropa = puertos.every((p) => (territories[p]?.armies ?? 0) < 2);
    poderes.push(
      objetivos.length > 0
        ? { ...base, estado: "listo", motivo: AL_APUNTAR.puerto }
        : {
            ...base,
            estado: "espera",
            motivo:
              ahoraNo ??
              (phase !== "ATTACK"
                ? "Se usa en la fase de ataque."
                : sinTropa
                  ? "Necesitas 2 ejércitos en el puerto."
                  : elegidas.length > 0
                    ? "Este turno ya usaste el puerto."
                    : "No hay costas enemigas que atacar."),
          },
    );
  }

  for (const lugar of ["fabrica", "aeropuerto", "radar"] as const) {
    const lugares = mios(lugar);
    if (lugares.length === 0) continue;
    const n = PODER_DE[lugar];
    poderes.push({
      nombre: n,
      estado: "siempre",
      lugares,
      listos: [],
      objetivos: [],
      motivo: EXPLICACION[n],
    });
  }
  return poderes;
}

/** El poder que da un territorio; null si es uno corriente. */
export function poderDelLugar(vista: Vista, id: TerritoryId): NombrePoder | null {
  const lugar = lugarEn(vista, id);
  return lugar === null ? null : PODER_DE[lugar];
}

/** Para la tarjeta y los avisos: qué es un lugar con poder y de quién es. */
export function textoDelLugar(vista: Vista, id: TerritoryId): string | null {
  const lugar = lugarEn(vista, id);
  if (lugar === null) return null;
  const dueno = vista.publico.territories[id]?.owner;
  const de =
    dueno === vista.yo
      ? lugar === "fortaleza" || lugar === "fabrica"
        ? "tuya"
        : lugar === "radar"
          ? "tuyos"
          : "tuyo"
      : dueno === undefined || dueno === null || dueno === "neutral"
        ? "sin dueño"
        : `de ${vista.publico.players[dueno]?.name ?? dueno}`;
  return `${NOMBRE_LUGAR[lugar]} ${de}`;
}

/** Por qué no se puede atacar (o lanzar un misil a) un territorio, si es por estar protegido. */
export function proteccion(vista: Vista, id: TerritoryId, con: "ataque" | "misil"): string | null {
  const dueno = vista.publico.territories[id]?.owner;
  if (!vista.publico.dynamics || !dueno) return null;
  if (estaBlindado(vista.publico, id))
    return dueno === vista.yo
      ? "Protegido: nadie puede atacarlo hasta tu próximo turno."
      : `Protegido: no se puede atacar hasta el próximo turno de ${vista.publico.players[dueno]?.name ?? dueno}.`;
  if (con === "misil" && dueno !== vista.yo && frenaMisiles(vista.publico, id))
    return "Protegido por un antimisiles: aquí no caen misiles.";
  return null;
}

/** Lo que deja el misil: quita la mitad, redondeando hacia abajo. */
export const trasElMisil = (ejercitos: number): number => ejercitos - Math.floor(ejercitos / 2);
