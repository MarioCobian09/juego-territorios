// Lo que el anfitrión puede cambiar con la partida empezada; vive dentro de ⚙ Ajustes (ADR-0039).
import type { GameConfig } from "@territorios/shared";

const TIEMPOS: { valor: number | null; texto: string }[] = [
  { valor: null, texto: "Sin límite" },
  { valor: 30, texto: "30 segundos" },
  { valor: 60, texto: "1 minuto" },
  { valor: 120, texto: "2 minutos" },
  { valor: 300, texto: "5 minutos" },
];

/** «2 minutos», «Sin límite»… */
export function textoTiempo(valor: number | null): string {
  if (valor === null) return "Sin límite";
  return TIEMPOS.find((t) => t.valor === valor)?.texto ?? `${valor} segundos`;
}

export function SeccionPartida({
  dados,
  alCambiarDados,
  tiempo,
  turno,
}: {
  dados?: GameConfig["defenderDice"];
  alCambiarDados?: (modo: GameConfig["defenderDice"]) => void;
  tiempo?: { valor: number | null; alCambiar(segundos: number | null): void };
  /** Quien bloquea ahora; `deTodos`: en las fases a la vez se cierra lo de todos los que faltan. */
  turno?: { nombre: string; deTodos: boolean; alTerminar(): void };
}) {
  const tiempos =
    tiempo && !TIEMPOS.some((t) => t.valor === tiempo.valor)
      ? [...TIEMPOS, { valor: tiempo.valor, texto: textoTiempo(tiempo.valor) }]
      : TIEMPOS;
  return (
    <section className="ajustes-partida" aria-label="Partida">
      <h3>Partida</h3>
      {dados !== undefined && alCambiarDados && (
        <label>
          Dados del defensor
          <select
            value={dados}
            onChange={(e) => alCambiarDados(e.target.value as GameConfig["defenderDice"])}
          >
            <option value="auto-max">Siempre el máximo (2 si puede)</option>
            <option value="defender-chooses">El defensor elige (1 o 2)</option>
          </select>
        </label>
      )}
      {tiempo && (
        <label>
          Tiempo por turno
          <select
            value={String(tiempo.valor)}
            onChange={(e) =>
              tiempo.alCambiar(e.target.value === "null" ? null : Number(e.target.value))
            }
          >
            {tiempos.map((t) => (
              <option key={String(t.valor)} value={String(t.valor)}>
                {t.texto}
              </option>
            ))}
          </select>
        </label>
      )}
      {turno && (
        <>
          <p>
            {turno.deTodos ? "Falta gente por terminar." : `Ahora decide: ${turno.nombre}.`} El
            servidor juega por quien falte.
          </p>
          <button type="button" className="boton" onClick={turno.alTerminar}>
            {turno.deTodos ? "Cerrar lo que falta de todos" : "Terminar su turno"}
          </button>
        </>
      )}
    </section>
  );
}
