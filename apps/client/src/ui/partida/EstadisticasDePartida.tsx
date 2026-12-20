// Trae las jugadas de la partida en curso (local: de la memoria; en línea: del servidor, con mi
// asiento) y abre la ventana de estadísticas.
import { useEffect, useState } from "react";
import type { GameEvent, PublicGameState } from "@territorios/shared";
import { pedirCronica } from "../../net/api";
import { leerAsiento } from "../../net/identidad";
import type { Sesion } from "../../sesion/tipos";
import { PanelEstadisticas } from "./PanelEstadisticas";

export function EstadisticasDePartida({
  sesion,
  codigo,
  publico,
  alCerrar,
}: {
  sesion: Sesion;
  /** Código de la sala; null en partida local. */
  codigo: string | null;
  publico: PublicGameState;
  alCerrar(): void;
}) {
  const [remota, setRemota] = useState<GameEvent[] | null>(null);
  useEffect(() => {
    if (codigo === null) return;
    let vivo = true;
    pedirCronica(codigo, {}, leerAsiento(codigo)?.token)
      .then((e) => vivo && setRemota(e))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [codigo, publico.turn]);
  const eventos = codigo === null ? (sesion.cronica?.() ?? null) : remota;
  return <PanelEstadisticas publico={publico} eventos={eventos} alCerrar={alCerrar} />;
}
