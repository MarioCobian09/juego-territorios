// Escenas cortas del modo Reinos: lo que se cuenta sin palabras entre jugada y jugada.
import { useEffect, useRef } from "react";
import type { CartaReino, PlayerId, SucesoReinos, TerritoryId } from "@territorios/shared";
import { dur } from "../../estado/velocidad";
import { dibujo, type NombreGlifo } from "./glifos";
import { Glifo } from "./Glifo";
import { Naipe } from "./Cartas";
import type { Casa } from "./Casas";

/** Estandarte que se desenrolla: ronda nueva y quién la abre. */
export function EscenaRonda({ ronda, primero }: { ronda: number; primero: Casa | undefined }) {
  return (
    <div className="rn-escena rn-ronda" role="status">
      <div
        className="rn-banda"
        style={{ "--c": primero ? primero.css : "#8f3322" } as React.CSSProperties}
      >
        <i className="rn-primero" aria-hidden="true" />
        <strong>{romano(ronda)}</strong>
        <span>{primero?.nombre}</span>
      </div>
    </div>
  );
}

export function romano(n: number): string {
  const tabla: [number, string][] = [
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let resto = n;
  let s = "";
  for (const [v, letra] of tabla) {
    for (; resto >= v; resto -= v) s += letra;
  }
  return s;
}

/** Los cofres se abren a la vez: la pila más alta empieza, o se queda con el mando de los mercenarios. */
export function EscenaPujas({
  suceso,
  casas,
}: {
  suceso: Extract<SucesoReinos, { tipo: "PUJAS" | "MANDO" }>;
  casas: readonly Casa[];
}) {
  return (
    <div className="rn-escena rn-pujas" role="status">
      {suceso.tipo === "MANDO" && <Glifo de="mercenario" className="rn-lema" />}
      {casas.map((c) => {
        if (suceso.pujas[c.id] === undefined) return null;
        const n = suceso.pujas[c.id] ?? 0;
        return (
          <div
            key={c.id}
            className={`rn-pila${c.id === (suceso.tipo === "MANDO" ? suceso.gana : suceso.primero) ? " gana" : ""}`}
            style={{ "--c": c.css } as React.CSSProperties}
          >
            <span className="rn-monedas">
              {Array.from({ length: n }, (_, i) => (
                <i key={i} style={{ "--k": i } as React.CSSProperties}>
                  <Glifo de="moneda" />
                </i>
              ))}
            </span>
            <b>{n}</b>
            <Glifo de="escudo" color={c.css} />
            <small>{c.nombre}</small>
          </div>
        );
      })}
    </div>
  );
}

/** La carta que se juega: se da la vuelta en el centro. */
export function EscenaCarta({ carta, color }: { carta: CartaReino; color: string }) {
  return (
    <div className="rn-escena rn-jugada" style={{ "--c": color } as React.CSSProperties}>
      <div className="rn-vuelta">
        <span className="rn-dorso" />
        <Naipe carta={carta} />
      </div>
    </div>
  );
}

/** Recuento de coronas al cerrar la ronda, o una casa que cae. */
export function EscenaCaida({ casa }: { casa: Casa | undefined }) {
  if (!casa) return null;
  return (
    <div className="rn-escena rn-caida" role="status" aria-label={`Cae ${casa.nombre}`}>
      <span style={{ "--c": casa.css } as React.CSSProperties}>
        <Glifo de="escudo" color={casa.css} />
        <small>{casa.nombre}</small>
      </span>
    </div>
  );
}

/** Coronación de quien gana; un toque pasa a los resultados. */
export function Coronacion({ casa, alSeguir }: { casa: Casa; alSeguir(): void }) {
  const color = casa.css;
  return (
    <button
      type="button"
      className="rn-escena rn-coronacion"
      style={{ "--c": color } as React.CSSProperties}
      aria-label={`${casa.nombre} reina en Europa. Ver resultados`}
      onClick={alSeguir}
    >
      <span className="rn-rayos" aria-hidden="true" />
      <Glifo de="escudo" color={color} className="rn-trono" />
      <Glifo de="corona" className="rn-desciende" />
      <strong>{casa.nombre}</strong>
    </button>
  );
}

/** Con varias personas en el mismo aparato: el pergamino sigue cerrado hasta que lo abre quien toca. */
export function PergaminoCerrado({ casa, alAbrir }: { casa: Casa; alAbrir(): void }) {
  const color = casa.css;
  return (
    <button
      type="button"
      className="rn-cerrado"
      style={{ "--c": color } as React.CSSProperties}
      aria-label={`Soy ${casa.nombre}`}
      onClick={alAbrir}
    >
      <span className="rn-rollo">
        <Glifo de="escudo" color={color} />
        <strong>{casa.nombre}</strong>
        <Glifo de="dedo" className="rn-toca" />
      </span>
    </button>
  );
}

interface Punto {
  x: number;
  y: number;
}
function centro(selector: string): Punto | null {
  const r = document.querySelector(selector)?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}
const enMapa = (t: TerritoryId) =>
  centro(`.mapa-vista .insignia[data-territorio="${CSS.escape(t)}"] .insignia-numero`) ??
  centro(`.mapa-vista .insignia[data-territorio="${CSS.escape(t)}"]`);
const enCasa = (p: PlayerId) => centro(`.rn-casa[data-jugador="${CSS.escape(p)}"] .rn-oro`);

interface Vuelo {
  de: Punto | null;
  a: Punto | null;
  glifo: NombreGlifo | "piedra";
  espera: number;
  /** Altura del arco (px). */
  arco: number;
}

/** Qué vuela por la pantalla con cada suceso: monedas del tributo, pagos, piedras de catapulta. */
function vuelosDe(s: SucesoReinos): Vuelo[] {
  const moneda = (de: Punto | null, a: Punto | null, i: number): Vuelo => ({
    de,
    a,
    glifo: "moneda",
    espera: i * 90,
    arco: 50,
  });
  switch (s.tipo) {
    case "TRIBUTO":
      return s.territorios.slice(0, 12).map((t, i) => moneda(enMapa(t), enCasa(s.jugador), i));
    case "COMPRA":
      return s.compras
        .slice(0, 8)
        .map((c, i) => moneda(enCasa(s.jugador), enMapa(c.territorio), i));
    case "CIUDAD":
      return Array.from({ length: s.oro }, (_, i) =>
        moneda(enMapa(s.territorio), enCasa(s.jugador), i),
      );
    case "EXPANSION":
      return Array.from({ length: s.oro }, (_, i) => moneda(enMapa(s.a), enCasa(s.jugador), i + 8));
    case "ASALTO":
      return s.dados.slice(0, 8).map((_, i) => ({
        de: enMapa(s.desde),
        a: enMapa(s.a),
        glifo: "piedra" as const,
        espera: i * 70,
        arco: 110,
      }));
    default:
      return [];
  }
}

/** Capa de lo que vuela; cada `clave` nueva lanza los de su suceso una vez. */
export function Vuelos({ suceso, clave }: { suceso: SucesoReinos | null; clave: number }) {
  const capa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const raiz = capa.current;
    if (!raiz || suceso === null || typeof raiz.animate !== "function") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const origen = raiz.getBoundingClientRect();
    const nodos = vuelosDe(suceso).flatMap((v) => {
      if (!v.de || !v.a) return [];
      const n = document.createElement("span");
      n.className = `rn-vuela ${v.glifo}`;
      if (v.glifo !== "piedra") n.innerHTML = `<svg viewBox="0 0 32 32">${dibujo(v.glifo)}</svg>`;
      raiz.appendChild(n);
      const p = (q: Punto, dy = 0, escala = 1) =>
        `translate(${q.x - origen.left}px, ${q.y - origen.top + dy}px) scale(${escala})`;
      const medio = { x: (v.de.x + v.a.x) / 2, y: (v.de.y + v.a.y) / 2 };
      n.animate(
        [
          { transform: p(v.de, 0, 0.5), opacity: 0, easing: "ease-out" },
          { transform: p(v.de, -8, 1), opacity: 1, offset: 0.12, easing: "ease-out" },
          { transform: p(medio, -v.arco, 1.15), offset: 0.55, easing: "ease-in" },
          { transform: p(v.a, 0, 0.7), opacity: 1, offset: 0.96 },
          { transform: p(v.a, 0, 0.4), opacity: 0 },
        ],
        { duration: dur(820), delay: dur(v.espera), fill: "both" },
      ).onfinish = () => n.remove();
      return [n];
    });
    return () => nodos.forEach((n) => n.remove());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return <div ref={capa} className="rn-vuelos" aria-hidden="true" />;
}
