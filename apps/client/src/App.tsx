import { useApp } from "./estado/app";
import { AvisoGuardado } from "./ui/AvisoGuardado";
import { Inicio } from "./ui/Inicio";
import { Partida } from "./ui/Partida";
import { Preparar } from "./ui/Preparar";
import { Resultados } from "./ui/Resultados";
import "./ui/ui.css";

/** Enrutado de pantallas (SPEC-UX-001 §2): Inicio → Preparar → Partida → Resultados. */
export function App() {
  const pantalla = useApp((s) => s.pantalla);
  const sesion = useApp((s) => s.sesion);
  return (
    <div className="app">
      {pantalla !== "inicio" && pantalla !== "preparar" && <AvisoGuardado sesion={sesion} />}
      {pantalla === "inicio" && <Inicio />}
      {pantalla === "preparar" && <Preparar />}
      {pantalla === "partida" && <Partida />}
      {pantalla === "resultados" && <Resultados />}
    </div>
  );
}
