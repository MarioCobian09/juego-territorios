import { useEffect, useMemo, useState } from "react";
import type { Action } from "@territorios/shared";
import { useApp } from "../estado/app";
import { enlaceDeSala } from "../net/enlace";
import { copiarTexto } from "./copiar";
import { borrarAsiento } from "../net/identidad";
import {
  accionDeCambio,
  ajustesDeConfig,
  ajustesDeSala,
  asientosEnOrden,
  motivoNoEmpezar,
  rondasValidas,
  type AjustesPartida,
  type AjustesSala,
} from "../sesion/comun/lobby";
import { opcionesDeMapa } from "../sesion/local/preparacion";
import { Chat } from "./Chat";
import { infoColor } from "./colores";
import { FlechasColor } from "./FlechasColor";
import { ConfiguracionPartida } from "./configuracion/ConfiguracionPartida";
import { comoRemota, useVersionSesion } from "./usarSesion";

const TEXTO_CONEXION = { reconnecting: "Reconectando…", away: "Ausente" } as const;

/**
 * Lobby de la sala en línea (SPEC-UX-001 §8.1): código y enlace de invitación, asientos con su
 * estado, y la configuración, que solo edita el anfitrión. Cuando la partida empieza (o se
 * reentra a una ya empezada) pasa a la pantalla de partida.
 */
export function Lobby() {
  const sesion = useApp((s) => s.sesion);
  const sala = useApp((s) => s.sala);
  const irAInicio = useApp((s) => s.irAInicio);
  const entrarAPartidaEnLinea = useApp((s) => s.entrarAPartidaEnLinea);
  const remota = comoRemota(sesion);
  const version = useVersionSesion(sesion);
  const lista = remota?.lista() === true;
  const [copiado, setCopiado] = useState<string | null>(null);
  const [rondasEditando, setRondasEditando] = useState<string | null>(null);

  // Cuando la sala ya no está en el lobby (empezó la partida) se pasa a jugar.
  useEffect(() => {
    if (lista) entrarAPartidaEnLinea();
  }, [lista, version, entrarAPartidaEnLinea]);

  const yo = remota?.yo() ?? "";
  const publico = lista && remota ? remota.vista(yo).publico : null;
  const soyAnfitrion = publico?.players[yo]?.isHost === true;
  const revancha = sala?.revancha ?? null;

  // Revancha: la sala nueva toma la configuración y los bots del grupo anterior (una sola vez).
  useEffect(() => {
    if (!remota || !lista || !soyAnfitrion || revancha === null) return;
    useApp.setState((s) => (s.sala ? { sala: { ...s.sala, revancha: null } } : {}));
    remota.enviar(yo, { type: "UPDATE_CONFIG", config: revancha.config });
    for (let i = 0; i < revancha.bots; i++) remota.enviar(yo, { type: "ADD_BOT" });
  }, [remota, lista, soyAnfitrion, revancha, yo]);

  const mapas = useMemo(() => opcionesDeMapa(), []);

  if (!sala) return null;

  function salir() {
    if (sala) borrarAsiento(sala.codigo);
    irAInicio();
  }

  const botonSalir = (
    <button type="button" className="boton" onClick={salir}>
      Salir
    </button>
  );

  if (!remota || !publico) {
    return (
      <main className="pantalla lobby">
        <h1>Sala {sala.codigo}</h1>
        <p role="status">Conectando con la sala…</p>
        <div className="acciones-fila">{botonSalir}</div>
      </main>
    );
  }

  const enviar = (a: Action | null) => {
    if (a !== null) remota.enviar(yo, a);
  };
  const asientos = asientosEnOrden(publico.players);
  const config = publico.config;
  const espectador = remota.rol() === "spectator";
  const yoJugador = publico.players[yo];
  const lleno = asientos.length >= config.maxPlayers;
  const motivo = soyAnfitrion ? motivoNoEmpezar(publico) : null;
  const enlace = enlaceDeSala(sala.codigo);
  const puedeCompartir = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const ajustes: AjustesPartida = {
    ...ajustesDeConfig(config),
    ...(rondasEditando !== null ? { rondas: rondasEditando } : {}),
  };
  const ajustesSala = ajustesDeSala(config);
  const jugadoresValidables = asientos.map(({ p }) => ({
    nombre: p.name,
    color: p.color,
    bot: p.isBot,
  }));

  function alCambiarAjustes(c: Partial<AjustesPartida>) {
    if (c.rondas !== undefined && Object.keys(c).length === 1) {
      setRondasEditando(c.rondas);
      return;
    }
    const limites = mapas.find((m) => m.id === c.mapa);
    enviar(
      accionDeCambio(
        c,
        config,
        limites ? { min: limites.jugadoresMin, max: limites.jugadoresMax } : null,
        asientos.length,
      ),
    );
  }

  function confirmarRondas() {
    if (rondasEditando === null) return;
    if (rondasValidas(rondasEditando)) {
      enviar(accionDeCambio({ rondas: rondasEditando }, config, null, asientos.length));
    }
    setRondasEditando(null);
  }

  function alCambiarSala(c: Partial<AjustesSala>) {
    enviar(accionDeCambio(c, config, null, asientos.length));
  }

  async function copiar() {
    const ok = await copiarTexto(enlace);
    setCopiado(ok ? "Enlace copiado" : "No se pudo copiar: selecciona el enlace y cópialo a mano.");
  }

  async function compartir() {
    try {
      await navigator.share({
        title: "Bastión",
        text: `Únete a mi sala de Bastión (código ${sala?.codigo}):`,
        url: enlace,
      });
    } catch {
      /* el usuario cerró el menú de compartir: no es un error */
    }
  }

  return (
    <main className="pantalla lobby">
      <h1>Sala {sala.codigo}</h1>
      {sala.deRevancha && (
        <p className="aviso" role="status">
          Revancha: esta es una sala nueva con la misma configuración. Pasa el enlace a tu grupo
          para que vuelva a entrar.
        </p>
      )}

      <section className="invitacion" aria-label="Invitar a la sala">
        <p className="detalle">Código de la sala</p>
        <p className="codigo-grande" aria-label={`Código ${sala.codigo.split("").join(" ")}`}>
          {sala.codigo}
        </p>
        <label className="campo">
          <span>Enlace de invitación</span>
          <input type="text" readOnly value={enlace} onFocus={(e) => e.currentTarget.select()} />
        </label>
        <div className="acciones-fila">
          <button type="button" className="boton" onClick={copiar}>
            Copiar enlace
          </button>
          {puedeCompartir && (
            <button type="button" className="boton" onClick={compartir}>
              Compartir
            </button>
          )}
        </div>
        <div aria-live="polite">{copiado && <p className="detalle">{copiado}</p>}</div>
        <p className="detalle aviso-navegador">
          Abre el enlace en Safari o Chrome y no cambies de navegador durante la partida.
        </p>
      </section>

      <section aria-labelledby="titulo-asientos">
        <h2 id="titulo-asientos">
          Jugadores ({asientos.length} de {config.maxPlayers})
        </h2>
        <ul className="lista-jugadores" aria-label="Jugadores">
          {asientos.map(({ id, p }) => {
            const c = infoColor(p.color);
            const conexion = p.connection === "connected" ? null : TEXTO_CONEXION[p.connection];
            return (
              <li
                key={id}
                className="fila-jugador asiento"
                style={{ "--c": c.css } as React.CSSProperties}
              >
                <span className="asiento-datos">
                  <strong className="asiento-nombre">{p.name}</strong>
                  <span className="etiquetas">
                    {p.isHost && <span className="etiqueta">Anfitrión</span>}
                    {id === yo && <span className="etiqueta">Tú</span>}
                    {p.isBot && <span className="etiqueta">Bot</span>}
                    {!p.isBot && !p.isHost && (
                      <span className={`etiqueta ${p.ready ? "ok" : "pendiente"}`}>
                        {p.ready ? "Listo" : "No está listo"}
                      </span>
                    )}
                    {conexion && <span className="etiqueta aviso-conexion">{conexion}</span>}
                  </span>
                </span>
                {id === yo && !espectador ? (
                  <FlechasColor
                    nombre="tu jugador"
                    color={p.color}
                    enUso={new Set(asientos.filter((x) => x.id !== yo).map((x) => x.p.color))}
                    alCambiar={(color) => enviar({ type: "PICK_COLOR", color })}
                  />
                ) : (
                  <span
                    className="insignia-color"
                    role="img"
                    aria-label={`Color de ${p.name}: ${c.nombre}`}
                  >
                    {c.emblema}
                  </span>
                )}
                {soyAnfitrion && id !== yo && (
                  <button
                    type="button"
                    className="quitar-jugador"
                    aria-label={`Quitar a ${p.name}`}
                    onClick={() => enviar({ type: "REMOVE_PLAYER", player: id })}
                  >
                    ✕
                  </button>
                )}
              </li>
            );
          })}
          {Array.from({ length: Math.max(0, config.maxPlayers - asientos.length) }, (_, k) => (
            <li key={`libre-${k}`} className="fila-jugador libre" aria-hidden="true">
              Esperando a jugador
            </li>
          ))}
        </ul>
        <p className="detalle">Espectadores: {publico.spectators}</p>
        {soyAnfitrion && (
          <div className="acciones-fila">
            <button
              type="button"
              className="boton"
              disabled={lleno}
              onClick={() => enviar({ type: "ADD_BOT" })}
            >
              Añadir bot
            </button>
            {lleno && <p className="detalle">La sala está llena.</p>}
          </div>
        )}
      </section>

      {yoJugador && !espectador && (
        <section aria-label="Tus ajustes" className="mis-ajustes">
          {!soyAnfitrion && (
            <button
              type="button"
              className={`boton${yoJugador.ready ? "" : " primario"}`}
              onClick={() => enviar({ type: "SET_READY", ready: !yoJugador.ready })}
            >
              {yoJugador.ready ? "No estoy listo" : "Listo"}
            </button>
          )}
        </section>
      )}
      {espectador && <p className="aviso">Estás mirando como espectador.</p>}

      <Chat sesion={remota} jugadores={publico.players} />

      <ConfiguracionPartida
        ajustes={ajustes}
        alCambiar={alCambiarAjustes}
        jugadores={jugadoresValidables}
        soloLectura={!soyAnfitrion}
        sala={{ ajustes: ajustesSala, alCambiar: alCambiarSala }}
        alConfirmarRondas={confirmarRondas}
      />

      {soyAnfitrion ? (
        <div className="empezar">
          <button
            type="button"
            className="boton primario grande"
            disabled={motivo !== null}
            aria-describedby="motivo-empezar"
            onClick={() => enviar({ type: "START_GAME" })}
          >
            Empezar
          </button>
          <p id="motivo-empezar" className="motivo-empezar" role="status">
            {motivo ?? ""}
          </p>
        </div>
      ) : (
        !espectador && (
          <p className="detalle">
            Esperando a que {asientos.find(({ p }) => p.isHost)?.p.name ?? "el anfitrión"} empiece
            la partida.
          </p>
        )
      )}

      <div className="acciones-fila">{botonSalir}</div>
    </main>
  );
}
