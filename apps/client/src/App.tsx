import { useEffect, useLayoutEffect } from "react";
import { instalarAudio } from "./audio/motor";
import { ponerMusica } from "./audio/musica";
import { useApp } from "./estado/app";
import { AvisoGuardado } from "./ui/AvisoGuardado";
import { AvisoRed } from "./ui/AvisoRed";
import { BarraSuperior } from "./ui/BarraSuperior";
import { EnLinea } from "./ui/EnLinea";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { FondoMundo } from "./ui/FondoMundo";
import { Inicio } from "./ui/Inicio";
import { Lobby } from "./ui/Lobby";
import { Partida } from "./ui/partida/Partida";
import { Preparar } from "./ui/Preparar";
import { Resultados } from "./ui/Resultados";
import { Unirse } from "./ui/Unirse";
import "./ui/ui.css";

/**
 * Enrutado de pantallas (SPEC-UX-001 §2): Inicio → Preparar → Partida → Resultados, y en línea
 * Inicio → Unirse → Sala (lobby) → Partida → Resultados. Un enlace `?sala=CODIGO` lleva a Unirse
 * (o reentra a la sala si este dispositivo ya tiene asiento).
 */
export function App() {
  const pantalla = useApp((s) => s.pantalla);
  const sesion = useApp((s) => s.sesion);
  const irAInicio = useApp((s) => s.irAInicio);
  const iniciarDesdeUrl = useApp((s) => s.iniciarDesdeUrl);
  useLayoutEffect(() => {
    iniciarDesdeUrl();
  }, [iniciarDesdeUrl]);
  useEffect(() => instalarAudio(), []);
  // La partida y los resultados ponen la suya (según cómo va cada quien).
  const enMenu = pantalla !== "partida" && pantalla !== "resultados";
  useEffect(() => {
    if (enMenu) ponerMusica("menu");
  }, [enMenu]);
  const conAvisos =
    pantalla !== "inicio" &&
    pantalla !== "enlinea" &&
    pantalla !== "preparar" &&
    pantalla !== "unirse";
  return (
    <div className={`app${pantalla === "partida" ? " app-partida" : " cascaron"}`}>
      {pantalla !== "partida" && <FondoMundo pantalla={pantalla} />}
      {pantalla !== "partida" && <BarraSuperior pantalla={pantalla} />}
      <ErrorBoundary alVolver={irAInicio}>
        {conAvisos && <AvisoGuardado sesion={sesion} />}
        {conAvisos && <AvisoRed sesion={sesion} />}
        {pantalla === "inicio" && <Inicio />}
        {pantalla === "enlinea" && <EnLinea />}
        {pantalla === "preparar" && <Preparar />}
        {pantalla === "unirse" && <Unirse />}
        {pantalla === "sala" && <Lobby />}
        {pantalla === "partida" && <Partida />}
        {pantalla === "resultados" && <Resultados />}
      </ErrorBoundary>
    </div>
  );
}
