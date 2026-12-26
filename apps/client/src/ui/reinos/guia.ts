// El letrero que dice en qué momento va la partida de Reinos y qué toca hacer (ADR-0051). Es puro.
import type { EstadoReinos, PlayerId, SucesoReinos, Tropa } from "@territorios/shared";
import { ciudadDe, cuantas, UNIDADES, valorTributo } from "../../sesion/comun/reinos";
import { esExpansion, modoDe, type Plan, type Tocables } from "./flujo";
import { DIBUJO_CARTA, NOMBRE_UNIDAD } from "./glifos";
import { NOMBRE_COMPRA, PARA_QUE } from "./saber";

export interface Guia {
  /** Los momentos de la preparación o de la ronda, y en cuál se está. */
  pasos: readonly string[];
  paso: number;
  titulo: string;
  texto: string;
  /** Le toca a quien mira. */
  mia: boolean;
}

const PREPARACION = ["Puja", "Ciudades"];
const RONDA = ["Elegir cartas", "Primera carta", "Segunda carta", "Batallas"];

const en = (t: string): string => {
  const c = ciudadDe(t)?.nombre;
  return c ? ` en ${c}` : "";
};
const n = (x: number, uno: string, varios: string): string => `${x} ${x === 1 ? uno : varios}`;

const lista = (x: string[]): string =>
  x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} y ${x.at(-1)}`;
const cuentas = (t: Partial<Tropa>): string[] =>
  UNIDADES.flatMap((u) => {
    const k = t[u] ?? 0;
    return k > 0 ? [n(k, ...NOMBRE_UNIDAD[u])] : [];
  });
/** «3 lacayos y 1 jinete». */
const tropa = (t: Partial<Tropa>): string => lista(cuentas(t));

function comprado(s: Extract<SucesoReinos, { tipo: "COMPRA" }>): string {
  const que: string[] = [];
  const nueva: Partial<Tropa> = {};
  const sitios = new Set<string>();
  for (const c of s.compras) {
    const ciudad = ciudadDe(c.territorio)?.nombre;
    if (ciudad) sitios.add(ciudad);
    if (c.que === "castillo") que.push("1 castillo");
    else nueva[c.que] = (nueva[c.que] ?? 0) + c.cantidad;
  }
  que.unshift(...cuentas(nueva));
  if (s.corona) que.push("1 corona");
  const donde = sitios.size > 0 ? ` para ${lista([...sitios])}` : "";
  return `Compra ${lista(que)}${donde}. Paga ${n(s.gasto, "moneda", "monedas")}.`;
}

/** Lo que se está viendo ahora mismo; también se guarda en «Qué pasó». */
export function contar(s: SucesoReinos): string {
  switch (s.tipo) {
    case "PUJAS":
      return "Se abren los cofres: quien más puso, empieza.";
    case "MANDO":
      return "Se abren los cofres: quien más puso, manda a los mercenarios.";
    case "CIUDAD":
      return `Se instala${en(s.territorio)}.`;
    case "RONDA":
      return "Empieza una ronda nueva.";
    case "CARTA":
      return `Usa «${DIBUJO_CARTA[s.carta].nombre}»: ${DIBUJO_CARTA[s.carta].corto}.`;
    case "EXPANSION":
      return s.disputa
        ? `Ataca${en(s.a)} con ${tropa(s.tropas)}. Se peleará al final de la ronda.`
        : `Ocupa ${ciudadDe(s.a)?.nombre ?? "una tierra libre"} con ${tropa(s.tropas)}${s.oro > 0 ? ` y gana ${n(s.oro, "moneda", "monedas")}` : ""}.`;
    case "MANIOBRA":
      return `Mueve ${tropa(s.tropas)}${ciudadDe(s.a) ? ` a ${ciudadDe(s.a)?.nombre}` : " entre sus tierras"}.`;
    case "TRIBUTO":
      return (
        `Cobra ${n(s.oro, "moneda", "monedas")} de sus tierras.` +
        s.regalos
          .map((r) => ` ${ciudadDe(r.territorio)?.nombre} le regala ${tropa(r.tropas)}.`)
          .join("")
      );
    case "COMPRA":
      return comprado(s);
    case "FORTIFICA":
      return `Su carta le regala ${n(s.cuantos, "lacayo", "lacayos")}${en(s.territorio)}.`;
    case "ASALTO":
      return `Sus catapultas disparan${en(s.a)} y derriban a ${s.bajas}.`;
    case "REY":
      return "Empezará la próxima ronda.";
    case "BATALLA":
      return `Batalla${en(s.territorio)}.`;
    case "CORONAS":
      return "Se cuentan las coronas.";
    case "ELIMINADO":
      return "Se queda sin ciudades y cae.";
    default:
      return "";
  }
}

function pedir(e: EstadoReinos, yo: PlayerId, plan: Plan, tocables: Tocables): [string, string] {
  if (e.fase === "puja")
    return ["¿Quién empieza?", "Echa monedas al cofre y séllalo. Paga quien más ponga."];
  if (e.fase === "mando")
    return ["Los mercenarios", "Echa monedas al cofre. Quien más ponga, los manda esta ronda."];
  if (e.fase === "ciudades") {
    if (plan.sitio === null) return ["Elige tu ciudad", "Toca una de las iluminadas."];
    return plan.vecino === null
      ? ["Elige tu ciudad", "Confirma con el sello, o toca un vecino para repartir la tropa."]
      : ["Reparte tu tropa", "Ajusta cuántos van al vecino y confirma con el sello."];
  }
  if (e.fase === "cartas") return ["Elige dos cartas", "Se jugarán en el orden en que las toques."];
  const nada = tocables.elegibles.length === 0;
  switch (modoDe(e, plan)) {
    case "tropas": {
      const titulo = e.turno?.orden ? "Conquista o mueve" : "Una marcha gratis";
      if (nada) return [titulo, "No puedes marchar. Toca el cuerno para seguir."];
      if (plan.desde === null) return [titulo, "Toca de dónde sale tu tropa."];
      const primero = plan.envios[0];
      if (!primero) return [titulo, "Toca a dónde va: tierra ajena conquista, la tuya mueve."];
      if (e.turno?.carta === "doble" && plan.envios.length === 1 && esExpansion(e, yo, primero.a))
        return ["¿Cuántos van?", "Ajusta y confirma, o toca otro vecino para ir a los dos."];
      const origen = e.casillas[plan.desde]?.tropas;
      const van = plan.envios.reduce((x, v) => x + cuantas(v.tropas), 0);
      if (origen && van === cuantas(origen))
        return ["¿Cuántos van?", "Se van todos: esa tierra dejará de ser tuya. Confirma o ajusta."];
      return ["¿Cuántos van?", `Van ${van}. Ajusta y confirma con el sello.`];
    }
    case "oro":
      if (plan.ficha !== null)
        return [
          `Compra: ${NOMBRE_COMPRA[plan.ficha]}`,
          `${PARA_QUE[plan.ficha]} Toca dónde ponerlo.`,
        ];
      if (plan.compras.length > 0 || plan.corona) return ["Compra", "Paga con el sello rojo."];
      if (plan.sitio !== null)
        return ["Cobra", `Confirma para cobrar ${valorTributo(e, yo, plan.sitio)}.`];
      return [
        "Cobra o compra",
        "Toca una ciudad para cobrar, o una ficha del puesto para comprar.",
      ];
    case "fortificar":
      if (nada) return ["Refuerzo gratis", "No hay dónde. Toca el cuerno para seguir."];
      return plan.sitio === null
        ? ["Refuerzo gratis", "Toca la ciudad que quieras defender: recibe lacayos."]
        : ["Refuerzo gratis", "Confirma con el sello."];
    case "asalto":
      if (nada) return ["Catapultas", "No hay a quién disparar. Toca el cuerno para seguir."];
      return plan.sitio === null
        ? ["Catapultas", "Toca el territorio al que disparan."]
        : ["Catapultas", "Confirma con el sello."];
    default:
      return ["Tu carta", "Toca el cuerno para seguir."];
  }
}

export function guiaReinos(d: {
  e: EstadoReinos;
  suceso: SucesoReinos | null;
  /** Con qué ejército juega quien mira. */
  yo: PlayerId;
  meToca: boolean;
  plan: Plan;
  tocables: Tocables;
  /** De quién es lo que pasa, ya con su nombre («Tú» si es quien mira). */
  quien: string | null;
}): Guia {
  const { e, suceso } = d;
  const antes =
    suceso?.tipo === "PUJAS" ||
    suceso?.tipo === "CIUDAD" ||
    (suceso === null && (e.fase === "puja" || e.fase === "ciudades"));
  const paso = antes
    ? suceso?.tipo === "CIUDAD" || (suceso === null && e.fase === "ciudades")
      ? 1
      : 0
    : suceso?.tipo === "BATALLA" || suceso?.tipo === "CORONAS" || suceso?.tipo === "ELIMINADO"
      ? 3
      : suceso?.tipo === "RONDA" || suceso?.tipo === "MANDO"
        ? 0
        : suceso?.tipo === "CARTA"
          ? suceso.paso + 1
          : e.fase === "ordenes"
            ? e.paso + 1
            : 0;
  const pasos = antes ? PREPARACION : RONDA;
  const base = { pasos, paso, mia: d.meToca && suceso === null };
  if (suceso !== null) {
    const texto = contar(suceso);
    if (texto !== "") return { ...base, titulo: d.quien ?? pasos[paso] ?? "", texto };
  }
  if (base.mia) {
    const [titulo, texto] = pedir(e, d.yo, d.plan, d.tocables);
    return { ...base, titulo, texto };
  }
  return d.quien !== null
    ? { ...base, titulo: d.quien, texto: "Está decidiendo su jugada." }
    : { ...base, titulo: pasos[paso] ?? "", texto: "Los demás están eligiendo en secreto." };
}
