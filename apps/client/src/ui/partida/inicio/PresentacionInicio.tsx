import { useEffect, useState } from "react";
import type { PlayerId, PublicGameState } from "@territorios/shared";
import { sonar } from "../../../audio/efectos";
import { imagenDe, type Construccion } from "../../../mapa/base3d";
import type { EstadoMapa } from "../../../mapa/tipos";
import { conColor, infoColor } from "../../colores";
import { IconoHud } from "../../iconos/IconoHud";
import { LUGAR } from "../dinamicasMapa";
import { EN_BREVE, NOMBRE_LUGAR, PODER_DE } from "../poderes";
import type { Presentacion } from "./usePresentacion";
import "./inicio.css";

/** El edificio tal como está en el mapa: con el color de uno de sus dueños, ya dibujado. */
function Edificio({ que, color }: { que: Construccion; color: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let sigue = true;
    void imagenDe(que, color, color).then((u) => sigue && setUrl(u));
    return () => {
      sigue = false;
    };
  }, [que, color]);
  if (url) return <img src={url} alt="" draggable={false} />;
  return que === "capital" ? null : <IconoHud nombre={PODER_DE[que]} />;
}

/**
 * La presentación del principio (ADR-0050): sobre el mapa que se va encendiendo, quién es cada color y,
 * después, qué son las capitales y cada lugar especial, en tres o cuatro palabras. Un toque la salta.
 */
export function PresentacionInicio({
  presentacion: { escenas, i },
  publico,
  estado,
  yo,
  alSaltar,
}: {
  presentacion: Presentacion;
  publico: PublicGameState;
  /** El mapa entero, para sacar de él los colores. */
  estado: EstadoMapa;
  yo: PlayerId | null;
  alSaltar(): void;
}) {
  const ahora = escenas[i];
  const tipo = ahora?.tipo;
  useEffect(() => {
    if (tipo === "jugador") sonar("tambor", 1);
    else if (tipo === "capitales") sonar("cuerno");
    else sonar("contador", i * 2);
  }, [tipo, i]);

  const vistas = escenas.slice(0, i + 1);
  const territorios = Object.entries(publico.territories);
  return (
    <button
      type="button"
      className="inicio-partida"
      aria-label="Saltar la presentación"
      onClick={alSaltar}
    >
      <span className="inicio-fila" key={tipo} data-que={tipo}>
        {vistas.map((e) => {
          if (e.tipo !== tipo) return null;
          if (e.tipo === "jugador") {
            const j = publico.players[e.jugador];
            const color = infoColor(j?.color ?? "red");
            return (
              <span key={e.jugador} className="inicio-jugador" style={conColor(color.css)}>
                <span aria-hidden="true">{color.emblema}</span>
                <strong>{e.jugador === yo ? "Tú" : j?.name}</strong>
                <span>{territorios.filter(([, t]) => t.owner === e.jugador).length}</span>
              </span>
            );
          }
          const lugar = e.tipo === "lugar" ? LUGAR[e.lugar] : null;
          const donde = territorios.flatMap(([id]) =>
            (lugar ? estado[id]?.lugar === lugar : estado[id]?.cuartel) ? [id] : [],
          );
          return (
            <span key={lugar ?? "capital"} className={`inicio-lugar${e === ahora ? " ahora" : ""}`}>
              <span className="inicio-dibujo">
                <Edificio
                  que={lugar ?? "capital"}
                  color={estado[donde[0] ?? ""]?.color ?? "#8e98a3"}
                />
                {donde.length > 1 && <b>×{donde.length}</b>}
              </span>
              <strong>{lugar ? NOMBRE_LUGAR[lugar] : "Capitales"}</strong>
              <span>{lugar ? EN_BREVE[PODER_DE[lugar]] : "Defiende la tuya"}</span>
            </span>
          );
        })}
      </span>
    </button>
  );
}
