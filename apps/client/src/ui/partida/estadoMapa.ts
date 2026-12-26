// Qué pinta el mapa en cada territorio: dueño (color y emblema de `infoColor`), ejércitos,
// colocaciones pendientes (total en naranja) y resaltado según el paso.
import type { TerritoryId } from "@territorios/shared";
import type { EstadoUI, Paso, Resaltado } from "../../flujo/tipos";
import type { EstadoMapa, ResaltadoMapa } from "../../mapa/tipos";
import type { Vista } from "../../sesion/tipos";
import { cantidadActual, colocadoEn } from "../../flujo/paso";
import { COLOR_NEUTRAL, infoColor } from "../colores";
import { lugarEn } from "./dinamicasMapa";

/** Territorios aún sin reclamar. */
const COLOR_LIBRE = "#5d5648";

/**
 * Solo los dos territorios en combate conservan su color; lo demás se oscurece. El estado de antes de la
 * tirada puede venir sin atenuar (quien defiende, o quien ataca mientras el otro elige sus dados).
 */
export function resaltarPelea(estado: EstadoMapa, par: readonly TerritoryId[]): EstadoMapa {
  return Object.fromEntries(
    Object.entries(estado).map(([id, e]) => [
      id,
      { ...e, resaltado: par.includes(id) ? ("seleccionado" as const) : ("atenuado" as const) },
    ]),
  );
}

/**
 * Eligiendo dónde usar un poder: solo se iluminan los objetivos (y de dónde sale), lo demás se oscurece.
 */
export function estadoPoder(
  estado: EstadoMapa,
  objetivos: readonly TerritoryId[],
  marca: ResaltadoMapa,
  elegido: TerritoryId | null,
  salida: TerritoryId | null,
): EstadoMapa {
  return Object.fromEntries(
    Object.entries(estado).map(([id, e]) => {
      const resaltado: ResaltadoMapa | undefined =
        id === elegido || id === salida
          ? "seleccionado"
          : objetivos.includes(id)
            ? marca
            : "atenuado";
      return [id, { ...e, resaltado }];
    }),
  );
}

/** El territorio «seleccionado»: el origen de un ataque o movimiento, o el territorio tocado. */
export function territorioSeleccionado(paso: Paso, ui: EstadoUI): TerritoryId | null {
  if ("origen" in paso) return paso.origen;
  switch (paso.tipo) {
    case "reclamar":
    case "elegir-cuartel":
    case "colocar-inicial":
    case "refuerzo":
      return ui.seleccion;
    default:
      return null;
  }
}

export function estadoMapa(
  vista: Vista,
  ui: EstadoUI,
  paso: Paso,
  resaltado: Record<TerritoryId, Resaltado>,
): EstadoMapa {
  const sel = territorioSeleccionado(paso, ui);
  // Todo lo que había por colocar va a un solo territorio: ese se marca en amarillo.
  const conPendientes = Object.keys(vista.publico.territories).filter(
    (id) => vista.publico.territories[id]?.owner === vista.yo && colocadoEn(vista, ui, id) > 0,
  );
  const unico =
    (paso.tipo === "refuerzo" || paso.tipo === "colocar-inicial") &&
    paso.faltan === 0 &&
    conPendientes.length === 1
      ? conPendientes[0]
      : undefined;
  const estado: EstadoMapa = {};
  const atenuar =
    paso.tipo === "colocar-inicial" ||
    paso.tipo === "refuerzo" ||
    paso.tipo === "ataque-destino" ||
    paso.tipo === "ataque-opciones" ||
    paso.tipo === "conquista" ||
    paso.tipo === "mover-destino" ||
    paso.tipo === "mover-cantidad";
  // Conquista: los números ya muestran el reparto elegido (origen − n, conquistado + n).
  // Mover tropas: igual, de origen a destino con la cantidad elegida.
  const mov =
    paso.tipo === "conquista"
      ? vista.publico.pendingConquestMove
      : paso.tipo === "mover-cantidad"
        ? { from: paso.origen, to: paso.destino }
        : null;
  const n = mov ? (cantidadActual(paso, ui, vista) ?? 0) : 0;
  // Cuarteles revelados: cada uno con el color de quien lo fundó (SPEC-REG-003 §4).
  const cuarteles = new Map(
    Object.entries(vista.publico.headquarters ?? {}).map(([p, t]) => [t, p] as const),
  );
  for (const [id, t] of Object.entries(vista.publico.territories)) {
    const fundador = vista.publico.players[cuarteles.get(id) ?? ""];
    const dueno =
      t.owner !== null && t.owner !== "neutral" ? vista.publico.players[t.owner] : undefined;
    const c = dueno ? infoColor(dueno.color) : null;
    const cambio = (ui.pendientes[id] ?? 0) + (ui.neutrales[id] ?? 0);
    // Colocación en secreto: lo ya enviado no está en el conteo público hasta que todos confirman.
    const secreto = vista.colocacion?.ocultos?.[id] ?? 0;
    let r: ResaltadoMapa | undefined = resaltado[id];
    // Oscurecer el resto solo al colocar ejércitos o cuando ya se está atacando.
    if (r === "atenuado" && !atenuar) r = undefined;
    if (paso.tipo === "ataque-destino" || paso.tipo === "mover-destino") {
      // Eligiendo a quién atacar o a dónde mover: sin contornos blancos; los destinos, más claros.
      if (r === "destino") r = "objetivo";
      else if (r === "elegible") r = undefined;
    } else if (sel === id && r !== undefined) r = "seleccionado";
    // Lugares especiales y territorios protegidos (ADR-0049).
    const din = vista.publico.dynamics;
    const lugar = lugarEn(vista, id);
    estado[id] = {
      ...(lugar ? { lugar } : {}),
      ...(lugar === "arsenal" && !din?.loaded.includes(id) ? { gastado: true } : {}),
      ...(din && Object.values(din.shields).includes(id) ? { blindado: true } : {}),
      color: c ? c.css : t.owner === "neutral" ? COLOR_NEUTRAL : COLOR_LIBRE,
      ejercitos:
        t.armies + secreto + Math.min(0, cambio) + (mov?.to === id ? n : mov?.from === id ? -n : 0),
      ...(c?.filo ? { filo: c.filo } : {}),
      emblema: c ? c.emblema : t.owner === "neutral" ? "○" : "·",
      ...(r !== undefined ? { resaltado: r } : {}),
      ...(cambio > 0 ? { cambio } : {}),
      ...(unico === id ? { todoAqui: true } : {}),
      ...(fundador ? { cuartel: infoColor(fundador.color).css } : {}),
    };
  }
  return estado;
}
