// Qué enseña el tutorial en cada paso del turno (SPEC-UX-003 §7). Función pura: recibe el paso y lo que se
// puede tocar, y devuelve la lección con lo que hay que iluminar.
import type { GameMode, TerritoryId } from "@territorios/shared";
import type { EstadoUI, Paso, Resaltado } from "../../flujo/tipos";

export interface Leccion {
  id: string;
  titulo: string;
  texto: string;
  /** Territorios que se iluminan. */
  territorios?: readonly TerritoryId[];
  /** Partes de la pantalla que se iluminan (selector CSS). */
  selector?: string;
  /** Lo que se explica con dibujos, uno por línea (los pinta quien usa el tutorial). */
  filas?: readonly { de: string; texto: string }[];
  /** Solo explica: se pasa con «Siguiente». Las demás terminan al hacer lo que piden. */
  soloLeer?: boolean;
}

const FINALIZAR = ".hud-despues";
const RUEDA = ".mapa-superposicion .botones-circulo";
const PANEL = ".panel-acciones";

/** Cómo se gana, según el modo: lo primero que se cuenta. */
export function objetivoDe(modo: GameMode): Leccion {
  const base = { id: `objetivo-${modo.type}`, soloLeer: true };
  switch (modo.type) {
    case "secret-missions":
      return {
        ...base,
        titulo: "Tienes una misión secreta",
        texto:
          "Gana quien cumpla primero la suya. Nadie ve la tuya: está en el botón 🎯, a la derecha.",
        selector: '.hud-botones [aria-label="Misión"]',
      };
    case "headquarters":
      return {
        ...base,
        titulo: "Protege tu cuartel",
        texto:
          "Cada jugador esconde un cuartel general. Gana quien conserve el suyo y capture los de los rivales.",
      };
    case "turn-limit":
      return {
        ...base,
        titulo: `Partida de ${modo.rounds} rondas`,
        texto: "Al acabar la última ronda gana quien tenga más territorios.",
      };
    default:
      return {
        ...base,
        titulo: "Conquista el mapa",
        texto: "Gana quien se quede con todos los territorios. Te guío en tu primer turno.",
      };
  }
}

export const LECCION_ZONAS: Leccion = {
  id: "zonas",
  titulo: "Las zonas dan ejércitos extra",
  texto:
    "Si tienes todos los territorios de una zona, recibes su bono cada turno. Toca 🏅 para ver las zonas pintadas en el mapa.",
  selector: '.hud-botones [aria-label="Bonos por zona"]',
  soloLeer: true,
};

/** La lección del paso actual (null: nada que enseñar, p. ej. en el turno de otro). */
export function leccionDePaso(
  paso: Paso,
  ui: Pick<EstadoUI, "seleccion">,
  resalte: Readonly<Record<TerritoryId, Resaltado>>,
): Leccion | null {
  const de = (...r: Resaltado[]) => Object.keys(resalte).filter((id) => r.includes(resalte[id]!));
  const elegibles = de("elegible");
  switch (paso.tipo) {
    case "reclamar":
      return ui.seleccion === null
        ? {
            id: "reclamar",
            titulo: "Elige un territorio",
            texto: "Toca uno libre. Conviene juntarlos: una zona completa da ejércitos extra.",
            territorios: elegibles,
          }
        : {
            id: "reclamar-confirmar",
            titulo: "Confirma con ✓",
            texto: "Es tuyo en cuanto pulses ✓. Si no te convence, toca otro.",
            selector: ".circulo-confirmar",
          };
    case "elegir-cuartel":
      return {
        id: "cuartel",
        titulo: "Elige tu cuartel",
        texto: "Toca uno tuyo, mejor lejos de los rivales, y confirma con ✓. Nadie verá cuál es.",
        ...(ui.seleccion === null
          ? { territorios: elegibles }
          : { selector: ".circulo-confirmar" }),
      };
    case "colocar-inicial":
    case "refuerzo": {
      const quedan = paso.faltan > 0;
      const neutrales = paso.tipo === "colocar-inicial" && paso.neutrales > 0;
      if (!quedan && neutrales)
        return {
          id: "neutrales",
          titulo: "Ahora, los neutrales",
          texto: "Los grises no son de nadie, pero se defienden. Reparte también sus ejércitos.",
          territorios: elegibles,
        };
      if (!quedan)
        return {
          id: "colocar-finalizar",
          titulo: "Listo: pulsa Finalizar",
          texto: "Ya pusiste todos. Hasta pulsarlo puedes quitar con − y cambiar de idea.",
          selector: FINALIZAR,
        };
      return ui.seleccion === null
        ? {
            id: "colocar-tocar",
            titulo: "Coloca tus ejércitos",
            texto:
              "Toca un territorio tuyo. Los que tienen enemigos al lado son los que más lo necesitan.",
            territorios: elegibles,
          }
        : {
            id: "colocar-sumar",
            titulo: "Suma con +",
            texto:
              "Usa + y −, o «Todos» para ponerlos juntos. Juntos en una frontera atacan mejor.",
            selector: RUEDA,
          };
    }
    case "canje":
      return {
        id: "canje",
        titulo: "Cambia cartas por ejércitos",
        texto:
          "Sirven tres iguales, una de cada tipo, o con comodín. Cada canje de la partida vale más que el anterior.",
        selector: PANEL,
      };
    case "ataque-menu":
    case "ataque-origen":
      return elegibles.length === 0
        ? {
            id: "ataque-sin",
            titulo: "Ahora no puedes atacar",
            texto: "Para atacar hace falta un territorio con 2 ejércitos o más junto a un enemigo.",
            selector: FINALIZAR,
          }
        : {
            id: "ataque-origen",
            titulo: "¿Desde dónde atacas?",
            texto:
              "Toca un territorio tuyo con 2 ejércitos o más. Si no quieres atacar, pulsa Finalizar.",
            territorios: elegibles,
            selector: FINALIZAR,
          };
    case "ataque-destino":
      return {
        id: "ataque-destino",
        titulo: "¿A quién?",
        texto: "Toca uno de los enemigos marcados. Busca uno con menos ejércitos que tú.",
        territorios: de("destino"),
      };
    case "ataque-opciones":
      return {
        id: "ataque-dados",
        titulo: "Tira los dados",
        texto:
          "Se comparan de mayor a menor y cada uno que pierde quita un ejército. En empate gana quien defiende.",
        selector: PANEL,
      };
    case "defensa":
      return {
        id: "defensa",
        titulo: "¡Te atacan!",
        texto:
          "Elige con cuántos dados te defiendes. Con 2 puedes ganar más, pero también perder 2.",
        selector: PANEL,
      };
    case "conquista":
      return {
        id: "conquista",
        titulo: "¡Es tuyo!",
        texto: "Elige cuántos pasan al nuevo territorio y pulsa ✓. Detrás se queda al menos uno.",
        selector: RUEDA,
      };
    case "mover-pregunta":
    case "mover-origen":
      return elegibles.length === 0
        ? {
            id: "mover-sin",
            titulo: "Termina tu turno",
            texto: "No hay tropas que mover. Pulsa Finalizar y juega el siguiente.",
            selector: FINALIZAR,
          }
        : {
            id: "mover-origen",
            titulo: "Mueve tropas una vez",
            texto:
              "Toca de dónde salen: mejor del interior hacia la frontera. Si no hace falta, pulsa Finalizar.",
            territorios: elegibles,
            selector: FINALIZAR,
          };
    case "mover-destino":
      return {
        id: "mover-destino",
        titulo: "¿A dónde van?",
        texto: "Toca otro territorio tuyo conectado por territorios tuyos.",
        territorios: de("destino"),
      };
    case "mover-cantidad":
      return {
        id: "mover-cantidad",
        titulo: "¿Cuántos?",
        texto:
          "Ajusta con − y +, y confirma con ✓: con eso acaba tu turno. Con ✕ lo dejas como estaba.",
        selector: RUEDA,
      };
    default:
      return null;
  }
}
