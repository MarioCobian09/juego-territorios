// La batalla contada en palabras: qué se tira, con qué se acierta y qué pasó (ADR-0051). Es puro.
import type { Rango, SucesoReinos, TiradaReino } from "@territorios/shared";

export interface Bando {
  nombre: string;
  /** Es el de quien mira. */
  yo: boolean;
}
type Bandos = { atacante: Bando; defensor: Bando };

const TEXTO: Record<Rango, readonly [string, string]> = {
  asedio: ["Disparan las catapultas", "Cada dado de 3 o más derriba a un rival."],
  arquero: ["Disparan los arqueros", "Cada dado de 5 o 6 derriba a un rival."],
  caballeria: ["Carga la caballería", "Cada dado de 3 o más derriba a un rival."],
  general: ["Chocan los ejércitos", "Gana el dado más alto. Empate: quien defiende."],
};

const pierde = (b: Bando, n: number): string =>
  b.yo ? `Tú pierdes ${n}` : `${b.nombre} pierde ${n}`;

export function leerTirada(
  t: TiradaReino,
  { atacante, defensor }: Bandos,
): { titulo: string; regla: string; resultado: string } {
  const [titulo, regla] = TEXTO[t.rango];
  const caen = [
    ...(t.bajasAtacante > 0 ? [pierde(atacante, t.bajasAtacante)] : []),
    ...(t.bajasDefensor > 0 ? [pierde(defensor, t.bajasDefensor)] : []),
  ];
  return {
    titulo,
    regla: t.repite ? "El castillo deja repetir los dados a quien defiende." : regla,
    resultado: caen.length > 0 ? `${caen.join(" · ")}.` : "Nadie cae.",
  };
}

/** Quién ganó y qué pasa con la tierra. */
export function finDeBatalla(
  s: Extract<SucesoReinos, { tipo: "BATALLA" }>,
  { atacante, defensor }: Bandos,
  lugar: string | null,
): string {
  const tierra = lugar ?? "la tierra";
  if (s.ganador === null) return "Cayeron los dos. La tierra queda libre.";
  if (s.ganador === s.atacante)
    return atacante.yo
      ? `¡Ganaste! Te quedas con ${tierra}.`
      : `${atacante.nombre} gana y se queda con ${tierra}.`;
  return defensor.yo
    ? `¡Resististe! Conservas ${tierra}.`
    : `${defensor.nombre} resiste y conserva ${tierra}.`;
}
