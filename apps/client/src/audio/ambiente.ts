// Qué música le toca a cada quien según cómo va (ADR-0038). Puro y solo con datos públicos: no revela
// misiones, cartas ni pujas.
import type { PlayerId, PublicGameState } from "@territorios/shared";

export type Ambiente = "menu" | "normal" | "ganando" | "perdiendo";

/** Fuerza de cada jugador vivo; la suma no importa, solo la proporción. */
export type Fuerzas = Readonly<Record<PlayerId, number>>;

/** Entrar cuesta más que quedarse: así la música no va y viene por una sola batalla. */
const ENTRA_GANANDO = 1.35;
const SIGUE_GANANDO = 1.2;
const ENTRA_PERDIENDO = 0.65;
const SIGUE_PERDIENDO = 0.8;

/** Territorios (60 %) y ejércitos (40 %) de cada jugador vivo, sobre el total de los jugadores. */
export function fuerzasDe(
  publico: Pick<PublicGameState, "players" | "territories">,
): Record<PlayerId, number> {
  const vivos = Object.keys(publico.players).filter((p) => !publico.players[p]?.eliminated);
  const cuenta = new Map(vivos.map((p) => [p, { territorios: 0, ejercitos: 0 }]));
  let territorios = 0;
  let ejercitos = 0;
  for (const t of Object.values(publico.territories)) {
    const c = t.owner === null ? undefined : cuenta.get(t.owner);
    if (!c) continue;
    c.territorios++;
    c.ejercitos += t.armies;
    territorios++;
    ejercitos += t.armies;
  }
  return Object.fromEntries(
    [...cuenta].map(([p, c]) => [
      p,
      (0.6 * c.territorios) / Math.max(1, territorios) +
        (0.4 * c.ejercitos) / Math.max(1, ejercitos),
    ]),
  );
}

/** El ambiente de `yo`, sabiendo cuál suena ahora. Quien ya no está en `fuerzas` fue eliminado. */
export function ambienteSegun(fuerzas: Fuerzas, yo: PlayerId, ahora: Ambiente): Ambiente {
  const mia = fuerzas[yo];
  if (mia === undefined) return "perdiendo";
  const todas = Object.values(fuerzas);
  const total = todas.reduce((a, b) => a + b, 0);
  if (todas.length < 2 || total === 0) return "normal";
  /** 1 = lo que le tocaría si fueran todos iguales. */
  const parte = (mia * todas.length) / total;
  if (parte >= (ahora === "ganando" ? SIGUE_GANANDO : ENTRA_GANANDO) && mia >= Math.max(...todas))
    return "ganando";
  if (parte < (ahora === "perdiendo" ? SIGUE_PERDIENDO : ENTRA_PERDIENDO)) return "perdiendo";
  return "normal";
}
