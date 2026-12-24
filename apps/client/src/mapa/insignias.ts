// Capa de insignias: un círculo/píldora por territorio con el color del dueño, el número de
// ejércitos y el emblema. Se coloca en el ancla del territorio y se contra-escala con el zoom
// con un tamaño en pantalla que crece con √zoom (SPEC-UX-004 §4, CA-4).
import type { EstadoMapa, EstadoTerritorio } from "./tipos";
import { LADO_BASE, SUELO_PLACA, imagenDe } from "./base3d";
import { dur } from "../estado/velocidad";

const NS = "http://www.w3.org/2000/svg";

/** Alto de la insignia en píxeles de pantalla. */
export const ALTO_INSIGNIA = 28;

/** La placa del blindaje mientras no hay imagen del modelo 3D: sus dos mitades y el filo interior. */
const PLACA = [
  "M0,-29 C-8,-24 -16,-22 -24,-22 V-3 C-24,13 -13,23 0,30 Z",
  "M0,-29 C8,-24 16,-22 24,-22 V-3 C24,13 13,23 0,30 Z",
];
const PLACA_FILO =
  "M0,-23.5 C-7,-19.5 -13,-18 -19.5,-17.5 V-3 C-19.5,10 -11,19 0,25 C11,19 19.5,10 19.5,-3 V-17.5 C13,-18 7,-19.5 0,-23.5 Z";

/** Texto del número: los ejércitos que habrá (los que hay más los colocados sin confirmar). */
export function textoInsignia(e: Pick<EstadoTerritorio, "ejercitos" | "cambio">): string {
  return String(e.ejercitos + (e.cambio ?? 0));
}

/** Ancho de la insignia en píxeles de pantalla según la longitud del texto. */
export function anchoInsignia(texto: string): number {
  return Math.max(26, texto.length * 8 + 14);
}

function el<K extends keyof SVGElementTagNameMap>(
  nombre: K,
  atributos: Record<string, string>,
): SVGElementTagNameMap[K] {
  const nodo = document.createElementNS(NS, nombre);
  for (const [k, v] of Object.entries(atributos)) nodo.setAttribute(k, v);
  return nodo;
}

interface Insignia {
  g: SVGGElement;
  fondo: SVGRectElement;
  numero: SVGTextElement;
  cuerpoEmblema: SVGCircleElement;
  emblema: SVGTextElement;
  /** Número al que va la insignia y el que se ve ahora (durante el conteo difieren). */
  objetivo?: number;
  mostrado?: number;
  conteo?: number;
  marca?: SVGGElement;
  /** Placa de acero detrás del número mientras el territorio está blindado. */
  placa?: SVGGElement | undefined;
  color?: string;
  /** El número espera (un misil va de camino): este es el que tocará al caer. */
  retenido?: { valor: number | null };
  /** Dibujo propio del territorio y su código, para no rehacerlo si no cambia. */
  adorno?: SVGGElement;
  codigoAdorno?: string;
}

/** ¿Se pueden animar los números y las explosiones? (con movimiento reducido, no). */
function puedeAnimar(): boolean {
  // Sin matchMedia o rAF (entornos de prueba) los números cambian al instante.
  if (typeof requestAnimationFrame !== "function" || typeof matchMedia !== "function") return false;
  return !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface CapaInsignias {
  elemento: SVGGElement;
  /** Pinta las insignias del estado; las de territorios que ya no están se ocultan. */
  actualizar(estado: EstadoMapa): void;
  /** Aplica la contra-escala (1 / escala de pantalla) a todas las insignias. */
  escalar(contra: number): void;
  /** Corre insignias en horizontal (unidades del mapa): las que se ven en la copia del mapa. */
  desplazar(desplazamientos: ReadonlyMap<string, number>): void;
  /** Gira las insignias (grados) para que se lean derechas cuando el mapa está girado. */
  girar(grados: number): void;
  /** Pequeña explosión en la insignia (perdió ejércitos en una batalla). */
  estallar(id: string): void;
  /** El número deja de cambiar hasta `soltar` (el misil aún no ha caído). */
  retener(id: string): void;
  soltar(id: string): void;
  /** La placa de este territorio no se ve hasta `encajarPlaca` (está cayendo en 3D). */
  esperarPlaca(id: string): void;
  encajarPlaca(id: string): void;
  /** «+n» (o «−n») que sube desde la insignia y se desvanece, con un destello del color del dueño. */
  sumar(id: string, n: number): void;
  /** Un dibujo (SVG) que marcha de `desde` a `hasta`, con un pequeño arco. */
  viajar(desde: string, hasta: string, glifo: string, corrimiento?: number): void;
}

/** Crea la capa `#capa-insignias` al final del SVG y devuelve sus operaciones. */
export function crearCapaInsignias(
  raiz: SVGSVGElement,
  anclas: Record<string, readonly [number, number]>,
  /** Rompe en 3D la placa de un territorio conquistado; `false`: no se puede y se cae sin más. */
  romperPlaca: (id: string) => boolean = () => false,
): CapaInsignias {
  const capa = el("g", { id: "capa-insignias", "pointer-events": "none" });
  raiz.appendChild(capa);
  const insignias = new Map<string, Insignia>();
  let contra = 1;
  let giro = 0;
  let corridas: ReadonlyMap<string, number> = new Map();
  const placasCayendo = new Set<string>();

  const colocar = (id: string, i: Insignia) => {
    const a = anclas[id];
    if (!a) return;
    i.g.setAttribute(
      "transform",
      `translate(${a[0] + (corridas.get(id) ?? 0)} ${a[1]}) rotate(${giro}) scale(${contra})`,
    );
  };

  /** Escribe el número y ajusta el ancho de la píldora (y el emblema) a su largo. */
  const pintarNumero = (i: Insignia, texto: string) => {
    const ancho = anchoInsignia(texto);
    i.fondo.setAttribute("width", String(ancho));
    i.fondo.setAttribute("x", String(-ancho / 2));
    i.numero.textContent = texto;
    i.cuerpoEmblema.setAttribute("cx", String(ancho / 2 - 1));
    i.emblema.setAttribute("x", String(ancho / 2 - 1));
  };

  /**
   * El número «corre» hasta el nuevo valor (refuerzos de un bot, bajas de una batalla) en vez de
   * saltar: rápido, más cuanto mayor el cambio.
   */
  const contar = (i: Insignia, hasta: number) => {
    if (i.conteo !== undefined) cancelAnimationFrame(i.conteo);
    const desde = i.mostrado ?? hasta;
    const ms = dur(Math.min(700, Math.max(260, Math.abs(hasta - desde) * 90)));
    const t0 = performance.now();
    const paso = (ahora: number) => {
      const t = Math.min(1, Math.max(0, (ahora - t0) / ms));
      const v = Math.round(desde + (hasta - desde) * (1 - (1 - t) ** 2));
      i.mostrado = v;
      pintarNumero(i, String(v));
      i.conteo = t < 1 ? requestAnimationFrame(paso) : undefined;
    };
    i.conteo = requestAnimationFrame(paso);
  };

  /** Pone, rompe (si el territorio cambió de manos) o retira la placa del blindaje. */
  const blindar = (id: string, i: Insignia, si: boolean, conquistado: boolean, nueva: boolean) => {
    if (si === (i.placa !== undefined)) return;
    if (si) {
      const placa = el("g", { class: "insignia-placa" });
      const [izquierda, derecha] = PLACA.map((d, n) => el("path", { class: `placa-${n}`, d }));
      if (izquierda && derecha) placa.append(izquierda, derecha);
      placa.append(el("path", { class: "placa-filo", d: PLACA_FILO }));
      void imagenDe("placa").then((url) => {
        if (!url || i.placa !== placa) return;
        placa.replaceChildren(
          el("image", {
            href: url,
            x: String(-SUELO_PLACA.x),
            y: String(-SUELO_PLACA.y),
            width: String(LADO_BASE),
            height: String(LADO_BASE),
          }),
        );
      });
      if (placasCayendo.has(id)) placa.classList.add("cayendo");
      else if (!nueva && puedeAnimar()) placa.classList.add("llega");
      i.g.insertBefore(placa, i.g.firstChild);
      i.placa = placa;
      return;
    }
    const placa = i.placa;
    i.placa = undefined;
    if (!puedeAnimar() || (conquistado && romperPlaca(id))) return placa?.remove();
    placa?.classList.remove("llega", "golpeada");
    placa?.classList.add(conquistado && !placa.querySelector("image") ? "rompe" : "cae");
    window.setTimeout(() => placa?.remove(), dur(700));
  };

  const crear = (id: string): Insignia => {
    const g = el("g", { class: "insignia", "data-territorio": id });
    const fondo = el("rect", { height: String(ALTO_INSIGNIA), y: String(-ALTO_INSIGNIA / 2) });
    fondo.setAttribute("rx", String(ALTO_INSIGNIA / 2));
    const numero = el("text", { class: "insignia-numero", "text-anchor": "middle", y: "5.5" });
    const cuerpoEmblema = el("circle", { class: "insignia-emblema-fondo", r: "8", cy: "-12" });
    const emblema = el("text", {
      class: "insignia-emblema",
      "text-anchor": "middle",
      "font-size": "10",
      y: "-8.5",
    });
    g.append(fondo, numero, cuerpoEmblema, emblema);
    capa.appendChild(g);
    const i: Insignia = { g, fondo, numero, cuerpoEmblema, emblema };
    insignias.set(id, i);
    colocar(id, i);
    return i;
  };

  return {
    elemento: capa,
    actualizar(estado) {
      for (const [id, i] of insignias) {
        if (!(id in estado)) i.g.setAttribute("display", "none");
      }
      for (const [id, e] of Object.entries(estado)) {
        if (!anclas[id]) continue;
        const i = insignias.get(id) ?? crear(id);
        const texto = textoInsignia(e);
        const valor = Number(texto);
        blindar(id, i, e.blindado === true, i.color !== e.color, i.color === undefined);
        i.color = e.color;
        i.g.removeAttribute("display");
        i.g.setAttribute("opacity", "1");
        // Cambio del estado (no una colocación sin confirmar): el número cuenta hasta el nuevo valor.
        if (i.retenido) {
          i.retenido.valor = valor;
        } else if (
          (e.cambio ?? 0) === 0 &&
          i.objetivo !== undefined &&
          valor !== i.objetivo &&
          puedeAnimar()
        ) {
          i.objetivo = valor;
          contar(i, valor);
        } else if (valor !== i.objetivo || i.conteo === undefined) {
          if (i.conteo !== undefined) cancelAnimationFrame(i.conteo);
          i.conteo = undefined;
          i.objetivo = valor;
          i.mostrado = valor;
          pintarNumero(i, texto);
        }
        const pendiente = (e.cambio ?? 0) > 0;
        i.g.classList.toggle("pendiente", pendiente);
        i.g.classList.toggle("todo-aqui", e.todoAqui === true);
        // «Todo aquí»: fondo blanco con el número del color del jugador (el amarillo no gustaba).
        i.fondo.style.fill = e.todoAqui
          ? "#fff"
          : e.resaltado === "atenuado"
            ? `color-mix(in srgb, ${e.color} 62%, #000)`
            : e.color;
        i.fondo.style.stroke = e.filo ?? "";
        i.numero.style.fill =
          e.filo ?? (e.todoAqui ? `color-mix(in srgb, ${e.color} 80%, #000)` : "");
        i.numero.style.stroke = e.filo ? "none" : "";
        if (e.marca && !i.marca) {
          i.marca = el("g", { class: "insignia-marca" });
          const signo = el("text", { "text-anchor": "middle", x: "-15", y: "-7" });
          signo.textContent = e.marca;
          i.marca.append(el("circle", { r: "8", cx: "-15", cy: "-11" }), signo);
          i.g.appendChild(i.marca);
        }
        if (i.marca) {
          i.marca.style.display = e.marca ? "" : "none";
          const signo = i.marca.querySelector("text");
          if (e.marca && signo && signo.textContent !== e.marca) signo.textContent = e.marca;
        }
        if ((e.adorno ?? "") !== (i.codigoAdorno ?? "")) {
          if (!i.adorno) {
            i.adorno = el("g", { class: "insignia-adorno" });
            i.g.insertBefore(i.adorno, i.g.firstChild);
          }
          i.codigoAdorno = e.adorno ?? "";
          i.adorno.innerHTML = i.codigoAdorno;
        }
        i.g.classList.toggle("sin-insignia", e.sinInsignia === true);
        i.cuerpoEmblema.style.stroke = e.color;
        i.emblema.textContent = e.emblema;
      }
    },
    girar(grados) {
      giro = grados;
      for (const [id, i] of insignias) colocar(id, i);
    },
    retener(id) {
      const i = insignias.get(id);
      if (i && !i.retenido) i.retenido = { valor: null };
    },
    soltar(id) {
      const i = insignias.get(id);
      const valor = i?.retenido?.valor ?? null;
      if (!i) return;
      delete i.retenido;
      if (valor === null || valor === i.objetivo) return;
      i.objetivo = valor;
      if (puedeAnimar()) contar(i, valor);
      else {
        i.mostrado = valor;
        pintarNumero(i, String(valor));
      }
    },
    esperarPlaca: (id) => void placasCayendo.add(id),
    encajarPlaca(id) {
      placasCayendo.delete(id);
      const placa = insignias.get(id)?.placa;
      if (!placa?.classList.contains("cayendo")) return;
      placa.classList.replace("cayendo", "golpeada");
    },
    estallar(id) {
      const i = insignias.get(id);
      if (!i || !puedeAnimar()) return;
      if (i.placa) {
        i.placa.classList.remove("llega", "golpeada");
        void i.g.getBoundingClientRect();
        i.placa.classList.add("golpeada");
      }
      const ms = dur(750);
      const chispas = el("g", { class: "estallido" });
      chispas.style.setProperty("--dur", `${ms}ms`);
      chispas.appendChild(el("circle", { class: "estallido-onda", r: "14" }));
      const n = 10;
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + (k % 2) * 0.3;
        const lejos = 26 + (k % 3) * 7;
        const c = el("circle", { class: "estallido-chispa", r: String(2.2 + (k % 3)) });
        c.style.setProperty("--dx", `${Math.cos(ang) * lejos}px`);
        c.style.setProperty("--dy", `${Math.sin(ang) * lejos}px`);
        chispas.appendChild(c);
      }
      i.g.insertBefore(chispas, i.fondo);
      i.g.classList.remove("golpe");
      void i.g.getBoundingClientRect(); // reinicia la sacudida si ya estaba
      i.g.classList.add("golpe");
      window.setTimeout(() => {
        chispas.remove();
        i.g.classList.remove("golpe");
      }, ms + 50);
    },
    sumar(id, n) {
      const i = insignias.get(id);
      if (!i || !puedeAnimar()) return;
      const ms = dur(1100);
      const g = el("g", { class: "suma" });
      g.style.setProperty("--dur", `${ms}ms`);
      const onda = el("circle", { class: "suma-onda", r: "15" });
      onda.style.stroke = i.fondo.style.fill || "#fff";
      const texto = el("text", { class: "suma-texto", "text-anchor": "middle", y: "-20" });
      texto.textContent = n > 0 ? `+${n}` : `−${-n}`;
      texto.classList.toggle("resta", n < 0);
      texto.style.setProperty("--dur", `${ms}ms`);
      g.append(onda, texto);
      i.g.insertBefore(g, i.fondo);
      i.g.appendChild(texto); // el número flotante va encima de la insignia
      window.setTimeout(() => {
        g.remove();
        texto.remove();
      }, ms + 50);
    },
    viajar(desde, hasta, glifo, corrimiento = 0) {
      const a = anclas[desde];
      const b = anclas[hasta];
      if (!a || !b || !puedeAnimar()) return;
      const ms = dur(900);
      const g = el("g", { class: "viaje" });
      // La tropa mira hacia donde va.
      const tropa = el("g", { class: "viaje-tropa" });
      if (b[0] + corrimiento < a[0]) tropa.setAttribute("transform", "scale(-1 1)");
      tropa.innerHTML = glifo;
      g.append(tropa);
      capa.appendChild(g);
      const t0 = performance.now();
      const paso = (ahora: number) => {
        if (!g.isConnected) return;
        const t = Math.min(1, Math.max(0, (ahora - t0) / ms));
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const x = a[0] + (b[0] + corrimiento - a[0]) * e;
        const salto = Math.sin(Math.PI * t) * 16 * contra; // un pequeño arco: se lee como movimiento
        const y = a[1] + (b[1] - a[1]) * e - salto;
        g.setAttribute("transform", `translate(${x} ${y}) rotate(${giro}) scale(${contra})`);
        if (t < 1) requestAnimationFrame(paso);
        else g.remove();
      };
      paso(t0);
    },
    desplazar(d) {
      corridas = d;
      for (const [id, i] of insignias) colocar(id, i);
    },
    escalar(nueva) {
      contra = nueva;
      for (const [id, i] of insignias) colocar(id, i);
    },
  };
}
