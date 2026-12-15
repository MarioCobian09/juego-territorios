import { useState } from "react";
import type { Paso } from "../../flujo/tipos";
import "./pistas.css";

const CLAVE = "territorios:pistas-vistas";

type Tema = "elegir" | "colocar" | "refuerzo" | "ataque" | "conquista" | "mover" | "cartas";

const TEXTOS: Record<Tema, string> = {
  elegir:
    "Elige territorios juntos: una zona completa da ejércitos extra en cada turno, y las zonas con pocas entradas se defienden mejor.",
  colocar:
    "Toca un territorio tuyo y usa − y + para repartir. Refuerza los que tienen enemigos al lado.",
  refuerzo:
    "Pon los ejércitos nuevos juntos en la frontera por la que vas a atacar: repartidos por todo el mapa sirven de poco.",
  ataque:
    "Atacas desde un territorio con 2 ejércitos o más. En empate gana quien defiende, así que conviene llegar con ventaja. Basta una conquista para llevarte una carta.",
  conquista: "Decide cuántos pasan al territorio ganado: detrás siempre se queda al menos uno.",
  mover:
    "Un solo movimiento por turno, entre territorios tuyos conectados. Úsalo para sacar tropas del interior hacia la frontera.",
  cartas:
    "Tres cartas iguales, una de cada tipo o con comodín se canjean por ejércitos. Cada canje de la partida vale más que el anterior.",
};

/** De qué trata la pista de este paso (null: nada que explicar). */
export function temaDePaso(paso: Paso): Tema | null {
  switch (paso.tipo) {
    case "reclamar":
      return "elegir";
    case "colocar-inicial":
      return "colocar";
    case "refuerzo":
      return "refuerzo";
    case "canje":
      return "cartas";
    case "ataque-menu":
    case "ataque-origen":
      return "ataque";
    case "conquista":
      return "conquista";
    case "mover-pregunta":
    case "mover-origen":
      return "mover";
    default:
      return null;
  }
}

function leer(): string[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
    return Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** Primera partida (SPEC-UX-003 §7): una pista corta la primera vez que aparece cada fase. */
export function Pistas({ paso }: { paso: Paso }) {
  const [vistas, setVistas] = useState(leer);
  const tema = temaDePaso(paso);
  if (tema === null || vistas.includes(tema)) return null;
  const guardar = (nuevas: string[]) => {
    setVistas(nuevas);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(nuevas));
    } catch {
      /* sin almacenamiento: se repetirá en la próxima partida */
    }
  };
  return (
    <aside className="pista-fase" aria-label="Pista">
      <p>💡 {TEXTOS[tema]}</p>
      <div>
        <button type="button" onClick={() => guardar(Object.keys(TEXTOS))}>
          No mostrar pistas
        </button>
        <button type="button" className="entendido" onClick={() => guardar([...vistas, tema])}>
          Vale
        </button>
      </div>
    </aside>
  );
}
