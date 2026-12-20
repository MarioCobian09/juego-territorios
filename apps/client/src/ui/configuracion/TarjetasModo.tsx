import type { GameMode } from "@territorios/shared";
import { MAX_RONDAS, nombreDeModo } from "../../sesion/local/preparacion";
import type { AjustesPartida } from "../../sesion/comun/lobby";
import { INFO_MODO } from "../../sesion/comun/opcionesPartida";

const TIPOS_MODO = Object.keys(INFO_MODO) as GameMode["type"][];

export function TarjetasModo({
  ajustes,
  alCambiar,
  motivo,
  alConfirmarRondas,
}: {
  ajustes: AjustesPartida;
  alCambiar(cambio: Partial<AjustesPartida>): void;
  motivo(tipo: GameMode["type"]): string | null;
  alConfirmarRondas?: () => void;
}) {
  return (
    <>
      <div className="tarjetas modos">
        {TIPOS_MODO.map((t) => {
          const porQue = motivo(t);
          const id = `motivo-${t}`;
          return (
            <div key={t} className="modo-hueco">
              <label
                className={`tarjeta modo${ajustes.modo === t ? " elegida" : ""}`}
                aria-disabled={(porQue !== null && t !== ajustes.modo) || undefined}
              >
                <input
                  type="radio"
                  name="modo"
                  value={t}
                  checked={ajustes.modo === t}
                  disabled={porQue !== null && t !== ajustes.modo}
                  aria-describedby={id}
                  onChange={() => alCambiar({ modo: t })}
                />
                <span className="modo-icono" aria-hidden="true">
                  {INFO_MODO[t].icono}
                </span>
                <span className="tarjeta-titulo">{nombreDeModo(t)}</span>
                <span className="tarjeta-detalle">{INFO_MODO[t].frase}</span>
                <span className="tarjeta-detalle">{INFO_MODO[t].jugadores} jugadores</span>
              </label>
              <small id={id} className="motivo">
                {porQue ?? ""}
              </small>
            </div>
          );
        })}
      </div>
      {ajustes.modo === "turn-limit" && (
        <label className="campo">
          <span>Número de rondas</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_RONDAS}
            value={ajustes.rondas}
            onChange={(e) => alCambiar({ rondas: e.target.value })}
            onBlur={alConfirmarRondas}
          />
        </label>
      )}
      {ajustes.modo === "headquarters" && (
        <label className="casilla">
          <input
            type="checkbox"
            checked={ajustes.cuartelCorto}
            onChange={(e) => alCambiar({ cuartelCorto: e.target.checked })}
          />
          <span>Objetivo reducido (partida más corta)</span>
        </label>
      )}
    </>
  );
}
