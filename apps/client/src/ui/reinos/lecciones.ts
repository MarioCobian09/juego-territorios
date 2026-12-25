// Tutorial del modo Reinos: una lección por cada cosa nueva, la primera vez que toca hacerla.
import type { EstadoReinos, PlayerId } from "@territorios/shared";
import type { Leccion } from "../tutorial/lecciones";
import { modoDe, type Plan, type Tocables } from "./flujo";

export function objetivoReinos(e: EstadoReinos): Leccion {
  return {
    id: "reinos-objetivo",
    soloLeer: true,
    titulo: `Reúne ${e.objetivo} coronas`,
    texto:
      "Cada ciudad vale una (Roma, dos) y también se compran. Gana quien las tenga al cerrar una ronda.",
    selector: ".rn-casa.mia",
  };
}

/** Qué significan las coronas del mapa. */
export const CORONAS_DEL_MAPA: Leccion = {
  id: "reinos-coronas",
  soloLeer: true,
  titulo: "Coronas doradas y negras",
  texto:
    "El número es lo que paga la ciudad. Las doradas, además, dan una ventaja: toca la ciudad para verla. Las negras, no.",
  territorios: ["francia", "suabia"],
};

/** La lección de este momento, o `null` si no hay nada nuevo que enseñar. */
export function leccionReinos(
  e: EstadoReinos,
  p: PlayerId,
  plan: Plan,
  tocables: Tocables,
): Leccion | null {
  if (e.fase === "puja") {
    return {
      id: "reinos-puja",
      titulo: "¿Cuánto pagas por empezar?",
      texto: "Echa monedas al cofre, en secreto, y séllalo. Solo paga quien más ofrezca.",
      selector: ".rn-puja",
    };
  }
  if (e.fase === "mando") {
    return {
      id: "reinos-mando",
      titulo: "¿Quién manda a los mercenarios?",
      texto:
        "Quien más ofrezca juega esta ronda con su ejército. Lo que pagues se lo quedan ellos.",
      selector: ".rn-puja",
    };
  }
  if (e.fase === "ciudades") {
    if (plan.sitio !== null) return null;
    return {
      id: "reinos-ciudad",
      titulo: "Elige tu ciudad",
      texto: "Cada una da una ventaja distinta. Toca una y confirma con el sello.",
      territorios: tocables.elegibles,
    };
  }
  if (e.fase === "cartas") {
    return {
      id: "reinos-cartas",
      titulo: "Elige dos cartas en secreto",
      texto: "Tócalas en el orden en que las jugarás: I y II.",
      selector: ".rn-abanico",
    };
  }
  switch (modoDe(e, plan)) {
    case "tropas":
      if (plan.desde === null) {
        return {
          id: "reinos-marcha",
          titulo: "Pon en marcha a tu tropa",
          texto: "Toca uno de tus territorios y luego a dónde va: tierra libre, rival o tuya.",
          territorios: tocables.elegibles.slice(0, 6),
        };
      }
      return plan.envios.length === 0
        ? {
            id: "reinos-destino",
            titulo: "¿A dónde?",
            texto: "Si hay rivales, la batalla se pelea al final de la ronda.",
            territorios: tocables.destinos,
          }
        : {
            id: "reinos-cuantos",
            titulo: "¿Cuántos van?",
            texto: "Toca cada tropa para sumar y confirma con el sello.",
            selector: ".rn-rueda",
          };
    case "oro":
      if (plan.ficha !== null || plan.sitio !== null) return null;
      return {
        id: "reinos-oro",
        titulo: "Cobra o compra",
        texto:
          "Toca una ciudad tuya para cobrar su tributo, o toma una ficha del mercado y ponla en el mapa.",
        selector: ".rn-mercado",
        territorios: tocables.elegibles,
      };
    case "fortificar":
      return {
        id: "reinos-fortificar",
        titulo: "Refuerza una ciudad",
        texto: "Esta carta regala 3 lacayos a una de tus ciudades (4 si tiene castillo).",
        territorios: tocables.elegibles,
      };
    case "asalto":
      return {
        id: "reinos-asalto",
        titulo: "Dispara tus catapultas",
        texto: "Toca un territorio rival vecino: cada catapulta lanza dos piedras.",
        territorios: tocables.elegibles,
      };
    default:
      return null;
  }
}
