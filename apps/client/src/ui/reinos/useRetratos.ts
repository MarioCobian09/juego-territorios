// Las miniaturas de la tropa (ADR-0047): se dibujan una vez por color, al empezar, y mientras tanto (o
// sin 3D) quedan los dibujos de tinta.
import { useEffect, useState } from "react";
import type { Unidad } from "@territorios/shared";
import { imagenDe } from "../../mapa/base3d";
import { UNIDADES } from "../../sesion/comun/reinos";
import { SIN_RETRATO, type Retrato } from "./figuras";

export function useRetratos(colores: readonly string[]): Retrato {
  const firma = [...new Set(colores)].sort().join("|");
  const [retrato, setRetrato] = useState<{ de: Retrato }>({ de: SIN_RETRATO });
  useEffect(() => {
    let vigente = true;
    const todos = firma
      .split("|")
      .flatMap((color) => UNIDADES.map((u) => [u, color] as [Unidad, string]));
    void Promise.all(
      todos.map(async ([u, color]) => [`${u}|${color}`, await imagenDe(u, "", color)] as const),
    ).then((hechas) => {
      if (!vigente) return;
      const urls = new Map(hechas);
      setRetrato({ de: (u, color) => urls.get(`${u}|${color}`) ?? null });
    });
    return () => {
      vigente = false;
    };
  }, [firma]);
  return retrato.de;
}
