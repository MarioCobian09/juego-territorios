import { useApp } from "./estado/app";
import { AvisoGuardado } from "./ui/AvisoGuardado";
import { AvisoRed } from "./ui/AvisoRed";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import { Inicio } from "./ui/Inicio";
import { Partida } from "./ui/partida/Partida";
import { Preparar } from "./ui/Preparar";
import { Resultados } from "./ui/Resultados";
import "./ui/ui.css";

/** Enrutado de pantallas (SPEC-UX-001 §2): Inicio → Preparar → Partida → Resultados. */
export function App() {
  const pantalla = useApp((s) => s.pantalla);
  const sesion = useApp((s) => s.sesion);
  const irAInicio = useApp((s) => s.irAInicio);
  return (
    <div className={`app${pantalla === "partida" ? " app-partida" : ""}`}>
      <ErrorBoundary alVolver={irAInicio}>
        {pantalla !== "inicio" && pantalla !== "preparar" && <AvisoGuardado sesion={sesion} />}
        {pantalla !== "inicio" && pantalla !== "preparar" && <AvisoRed sesion={sesion} />}
        {pantalla === "inicio" && <Inicio />}
        {pantalla === "preparar" && <Preparar />}
        {pantalla === "partida" && <Partida />}
        {pantalla === "resultados" && <Resultados />}
      </ErrorBoundary>
    </div>
  );
}
