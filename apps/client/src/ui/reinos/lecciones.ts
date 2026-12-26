// Tutorial del modo Reinos: una lección por cada cosa nueva, la primera vez que toca hacerla.
import type { EstadoReinos, PlayerId } from "@territorios/shared";
import type { Leccion } from "../tutorial/lecciones";
import type { SucesoReinos } from "@territorios/shared";
import { RANGOS_BATALLA, PRECIOS, SIGNOS, SOLDADOS } from "./saber";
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
  selector: '.construccion[data-territorio="francia"], .construccion[data-territorio="suabia"]',
};

const MONEDAS: Leccion = {
  id: "reinos-monedas",
  soloLeer: true,
  titulo: "Para qué sirven las monedas",
  texto:
    "Empiezas con 5. Con ellas compras soldados, castillos y coronas. Ganas más cobrando a tus ciudades y al ocupar una ciudad libre.",
  selector: ".rn-casa.mia .rn-oro",
};
const TROPA: Leccion = {
  id: "reinos-soldados",
  soloLeer: true,
  titulo: "Tus cuatro tipos de soldado",
  texto: "El número junto a cada figura dice cuántos hay.",
  filas: SOLDADOS,
};
const UNA_RONDA: Leccion = {
  id: "reinos-ronda",
  soloLeer: true,
  titulo: "Así va cada ronda",
  texto:
    "1) Todos eligen dos cartas en secreto. 2) Por turnos, cada quien usa la primera. 3) Otra vuelta con la segunda. 4) Se pelean las batallas y se cuentan las coronas.",
  selector: ".rn-guia",
};
const DIBUJOS: Leccion = {
  id: "reinos-dibujos",
  soloLeer: true,
  titulo: "Qué dice cada dibujo",
  texto: "Cada carta trae dos órdenes separadas por «o»: harás solo una.",
  filas: SIGNOS,
  selector: ".rn-abanico",
};
const ESTANDARTES: Leccion = {
  id: "reinos-estandartes",
  soloLeer: true,
  titulo: "Cómo van los demás",
  texto:
    "Arriba ves las coronas y monedas de cada quien, y sus dos cartas. El cuerno lo lleva quien empieza la ronda.",
  selector: ".rn-casas",
};
const CUERNO: Leccion = {
  id: "reinos-cuerno",
  soloLeer: true,
  titulo: "El cuerno termina tu carta",
  texto: "Tócalo si no quieres hacer nada más con ella. Si te queda algo por hacer, te avisa.",
  selector: ".rn-pasar",
};
const GASTADAS: Leccion = {
  id: "reinos-gastadas",
  soloLeer: true,
  titulo: "Las cartas usadas descansan",
  texto: "Ya no están en tu mano. Vuelven las ocho cuando las gastas todas, cada cuatro rondas.",
  selector: ".rn-abanico",
};
const MERCADO: Leccion = {
  id: "reinos-mercado",
  soloLeer: true,
  titulo: "Qué puedes comprar",
  texto: "Con esta carta cobras o compras, no las dos cosas.",
  filas: PRECIOS,
};

/** Lo que hay que saber antes de la lección de este momento, en orden. */
export function previasReinos(e: EstadoReinos, leccion: Leccion): Leccion[] {
  if (e.fase === "puja") return [objetivoReinos(e), CORONAS_DEL_MAPA, MONEDAS];
  if (e.fase === "cartas")
    return e.ronda < 2 ? [TROPA, UNA_RONDA, DIBUJOS] : [ESTANDARTES, GASTADAS];
  if (leccion.id === "reinos-marcha") return [CUERNO];
  if (leccion.id === "reinos-oro") return [MERCADO];
  return [];
}

/** Lo que se explica la primera vez que pasa, con la escena detenida. */
export function leccionSuceso(s: SucesoReinos | null): Leccion | null {
  switch (s?.tipo) {
    case "PUJAS":
      return {
        id: "reinos-cofres",
        soloLeer: true,
        titulo: "Se abren los cofres",
        texto: "Esto ofreció cada quien. Empieza quien puso más, y solo esa persona paga.",
        selector: ".rn-pila",
      };
    case "CIUDAD":
      return {
        id: "reinos-instalan",
        soloLeer: true,
        titulo: "Cada quien elige dónde empezar",
        texto:
          "Por turnos, todos ocupan ciudades libres y ponen ahí su primera tropa. El color de la tierra dice de quién es.",
      };
    case "CARTA":
      return {
        id: "reinos-turnos",
        soloLeer: true,
        titulo: "Se descubre una carta",
        texto:
          "Quien tiene el turno enseña su carta y la usa. El letrero de arriba a la izquierda dice siempre de quién es la jugada.",
        selector: ".rn-guia",
      };
    case "EXPANSION":
      return s.disputa
        ? {
            id: "reinos-disputa",
            soloLeer: true,
            titulo: "Tierra en disputa",
            texto:
              "Han entrado en tierra ajena. Las espadas la marcan y se peleará al final de la ronda. Hasta entonces no paga ni deja pasar.",
          }
        : null;
    case "TRIBUTO":
      return {
        id: "reinos-tributo",
        soloLeer: true,
        titulo: "Así se cobra",
        texto:
          "Paga la ciudad elegida y todo lo que esté unido a ella por tierras del mismo dueño: cada ciudad, su número; cada tierra sin ciudad, 1.",
      };
    case "ASALTO":
      return {
        id: "reinos-catapultas",
        soloLeer: true,
        titulo: "Disparo de catapultas",
        texto:
          "Cada catapulta lanza dos dados. Con 3 o más cae un soldado, y el rival no responde. No dispara por mar.",
      };
    case "REY":
      return {
        id: "reinos-rey",
        soloLeer: true,
        titulo: "Yo, el rey",
        texto: "Quien usa esta carta se lleva el cuerno: empezará la próxima ronda.",
      };
    case "BATALLA":
      return {
        id: "reinos-batalla",
        soloLeer: true,
        titulo: "Cómo se pelea",
        texto:
          "Los dos bandos tiran dados a la vez, en este orden, y se repite hasta que solo quede uno. Un dado dorado acertó.",
        filas: RANGOS_BATALLA,
      };
    case "CORONAS":
      return {
        id: "reinos-fin-ronda",
        soloLeer: true,
        titulo: "Fin de la ronda",
        texto:
          "Se cuentan las coronas. Si alguien ya tiene las que hacen falta, gana. Si no, eliges otras dos cartas.",
        selector: ".rn-coronas",
      };
    default:
      return null;
  }
}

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
    if (plan.sitio !== null)
      return {
        id: "reinos-ciudad-sello",
        titulo: "Confirma con el sello",
        texto:
          "Empiezas con un castillo y tus lacayos, los soldados de a pie. Si quieres, toca antes un vecino para mandar allí a algunos.",
        selector: ".rn-rueda .rn-sello",
        territorios: tocables.destinos,
      };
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
      texto:
        "Toca una para leer qué hace. La primera que elijas será la primera que uses. Luego confirma con el sello rojo.",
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
      if (plan.sitio !== null) return null;
      if (plan.ficha !== null)
        return {
          id: "reinos-comprar",
          titulo: "Ponlo en el mapa",
          texto: "Cada toque en una ciudad iluminada compra uno más. Paga con el sello rojo.",
          selector: ".rn-puesto.tomada",
          territorios: tocables.elegibles,
        };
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
        texto:
          "Fortificar sirve para defender: regala 3 lacayos a una ciudad tuya (4 si tiene castillo). Pónselos a la que tenga un rival cerca.",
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
