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
import { Chat, useChatNuevo } from "./Chat";
import { infoColor } from "./colores";
import { FlechasColor } from "./FlechasColor";
import { ConfiguracionPartida } from "./configuracion/ConfiguracionPartida";
import { ResumenInicio } from "./configuracion/ResumenInicio";
import { comoRemota, useVersionSesion } from "./usarSesion";
import "./lobby.css";

/** Secciones de la sala; en pantalla ancha los jugadores se ven siempre. */
type Pestana = "jugadores" | "partida" | "chat";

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
  const [pestana, setPestana] = useState<Pestana>("jugadores");
  const chat = useChatNuevo(remota, pestana === "chat");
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

  const anfitrion = asientos.find(({ p }) => p.isHost)?.p.name ?? "el anfitrión";
  const pestanas: { id: Pestana; texto: string; cuenta?: number }[] = [
    { id: "jugadores", texto: "Jugadores" },
    { id: "partida", texto: "Partida" },
    { id: "chat", texto: "Chat", cuenta: chat.sinLeer },
  ];

  return (
    <main className="pantalla lobby">
      <header className="lobby-cabecera">
        <div>
          <h1 className="solo-lector">Sala {sala.codigo}</h1>
          <span className="detalle">Código de la sala</span>
          <p className="codigo-grande" aria-label={`Código ${sala.codigo.split("").join(" ")}`}>
            {sala.codigo}
          </p>
        </div>
        <section className="lobby-invitar" aria-label="Invitar a la sala">
          <button type="button" className="boton" onClick={copiar}>
            Copiar enlace
          </button>
          {puedeCompartir && (
            <button type="button" className="boton" onClick={compartir}>
              Compartir
            </button>
          )}
        </section>
      </header>
      <div aria-live="polite">
        {copiado && <p className="detalle">{copiado}</p>}
        {copiado !== null && copiado !== "Enlace copiado" && (
          <label className="campo">
            <span>Enlace de invitación</span>
            <input type="text" readOnly value={enlace} onFocus={(e) => e.currentTarget.select()} />
          </label>
        )}
      </div>
      {sala.deRevancha && (
        <p className="aviso" role="status">
          Revancha: esta es una sala nueva con la misma configuración. Pasa el enlace a tu grupo
          para que vuelva a entrar.
        </p>
      )}
      {espectador && <p className="aviso">Estás mirando como espectador.</p>}

      <div className="lobby-pestanas" role="tablist" aria-label="Secciones de la sala">
        {pestanas.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            id={`pestana-${p.id}`}
            aria-controls={`panel-${p.id}`}
            aria-selected={pestana === p.id}
            className={`pestana pestana-${p.id}`}
            onClick={() => setPestana(p.id)}
          >
            {p.texto}
            {p.cuenta ? (
              <span className="sin-leer" aria-label={`${p.cuenta} sin leer`}>
                {p.cuenta}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="lobby-cuerpo" data-pestana={pestana}>
        <section
          id="panel-jugadores"
          className="lobby-panel lobby-jugadores"
          aria-labelledby="titulo-asientos"
        >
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
                  style={{ "--c": c.css, "--tinta": c.tinta } as React.CSSProperties}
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
          {publico.spectators > 0 && <p className="detalle">Espectadores: {publico.spectators}</p>}
          {soyAnfitrion && !lleno && (
            <button type="button" className="boton" onClick={() => enviar({ type: "ADD_BOT" })}>
              Añadir bot
            </button>
          )}
        </section>
        <section id="panel-partida" className="lobby-panel lobby-partida" aria-label="Partida">
          <ResumenInicio config={config} jugadores={Math.max(2, asientos.length)} />
          <ConfiguracionPartida
            inicio={{
              config,
              alElegir: (preset) => alCambiarAjustes({ preset }),
              alCambiar: alCambiarSala,
            }}
            ajustes={ajustes}
            alCambiar={alCambiarAjustes}
            jugadores={jugadoresValidables}
            soloLectura={!soyAnfitrion}
            sala={{ ajustes: ajustesSala, alCambiar: alCambiarSala }}
            alConfirmarRondas={confirmarRondas}
          />
        </section>
        <div id="panel-chat" className="lobby-panel lobby-chat">
          <Chat sesion={remota} jugadores={publico.players} />
        </div>
      </div>

      <footer className="lobby-pie">
        {soyAnfitrion ? (
          <>
            <p id="motivo-empezar" className="motivo-empezar" role="status">
              {motivo ?? ""}
            </p>
            <button
              type="button"
              className="boton primario grande"
              disabled={motivo !== null}
              aria-describedby="motivo-empezar"
              onClick={() => enviar({ type: "START_GAME" })}
            >
              Empezar
            </button>
          </>
        ) : (
          !espectador &&
          yoJugador && (
            <>
              <p className="motivo-empezar">Esperando a que {anfitrion} empiece la partida.</p>
              <button
                type="button"
                className={`boton grande${yoJugador.ready ? "" : " primario"}`}
                onClick={() => enviar({ type: "SET_READY", ready: !yoJugador.ready })}
              >
                {yoJugador.ready ? "No estoy listo" : "Listo"}
              </button>
            </>
          )
        )}
      </footer>
    </main>
  );
}
