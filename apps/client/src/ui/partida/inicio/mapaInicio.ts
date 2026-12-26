// Cómo se ve el mapa en cada momento de la presentación (ADR-0050): empieza a oscuras, cada jugador
// enciende lo suyo y luego se levantan las capitales y los lugares especiales. Es puro.
import type { PublicGameState } from "@territorios/shared";
import type { EstadoMapa } from "../../../mapa/tipos";
import { LUGAR } from "../dinamicasMapa";
import type { Presentacion } from "./usePresentacion";

/** Lo que aún no se ha enseñado. */
const A_OSCURAS = "#2c3a40";

export function mapaInicio(
  estado: EstadoMapa,
  p: PublicGameState,
  { escenas, i }: Presentacion,
): EstadoMapa {
  const vistas = escenas.slice(0, i + 1);
  const ahora = escenas[i];
  const hay = (cual: (typeof vistas)[number]["tipo"]) => vistas.some((e) => e.tipo === cual);
  const jugadores = new Set(vistas.flatMap((e) => (e.tipo === "jugador" ? [e.jugador] : [])));
  const lugares = new Set(vistas.flatMap((e) => (e.tipo === "lugar" ? [LUGAR[e.lugar]] : [])));
  return Object.fromEntries(
    Object.entries(estado).map(([id, completo]) => {
      // Sin lo construido ni resaltes: se van poniendo aquí.
      const e = { ...completo };
      delete e.lugar;
      delete e.cuartel;
      delete e.resaltado;
      const { lugar, cuartel } = completo;
      const dueno = p.territories[id]?.owner ?? "neutral";
      if (ahora?.tipo === "jugador" && dueno !== "neutral" && !jugadores.has(dueno))
        return [id, { ...e, relleno: A_OSCURAS, sinInsignia: true }];
      const enfocado =
        ahora?.tipo === "capitales"
          ? cuartel !== undefined
          : ahora?.tipo === "lugar"
            ? lugar === LUGAR[ahora.lugar]
            : true;
      return [
        id,
        {
          ...e,
          ...(lugar && lugares.has(lugar) ? { lugar } : {}),
          ...(cuartel && hay("capitales") ? { cuartel } : {}),
          ...(enfocado ? {} : { resaltado: "atenuado" as const }),
        },
      ];
    }),
  );
}
