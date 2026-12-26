import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GameEvent, PlayerColor, PlayerId } from "@territorios/shared";
import {
  alinear,
  cantidadActual,
  colocadoEn,
  contextoDe,
  destinosAtaque,
  destinosMover,
  limitesCantidad,
  etapaDePaso,
  objetivosColocar,
  objetivosNeutrales,
  origenesMover,
  pararActual,
  pasoActual,
} from "../../flujo/paso";
import { necesitaRelevo, humanoQueDecide } from "../../flujo/relevo";
import { resaltados } from "../../flujo/resaltados";
import { reducirUI } from "../../flujo/reductor";
import { crearEstadoUI, type EstadoUI, type EventoUI } from "../../flujo/tipos";
import { MapView, type CamaraControl, type Flotante } from "../../mapa/MapView";
import type { Flecha } from "../../mapa/flechas";
import { useApp, type DatosPartida } from "../../estado/app";
import type { OpcionesJugarBots } from "../../sesion/local/SesionLocal";
import type { Sesion } from "../../sesion/tipos";
import { instalarAtajos, type ManejadoresAtajos } from "../atajos";
import { Chat, useChatNuevo } from "../Chat";
import { Relevo } from "../Relevo";
import { comoRemota } from "../usarSesion";
import { PartidaReinos } from "../reinos/PartidaReinos";
import { Tutorial } from "../tutorial/Tutorial";
import { leccionDePaso } from "../tutorial/lecciones";
import { aprender } from "../tutorial/memoria";
import { continentesDelMapa } from "../../sesion/comun/continentes";
import { ESPERA_TRASLADO_MS } from "../../sesion/comun/presentacion";
import { BarraZonas } from "./BarraZonas";
import { estadoPorZonas } from "./zonas";
import { marcarMisionVista, misionVista } from "./mision/memoriaMision";
import { estadoMision, focoMision, misionEnMapa } from "./mision/misionMapa";
import { RevelarMision } from "./mision/RevelarMision";
import { VistaMision } from "./mision/VistaMision";
import { BatallaDados, hayWebGL, precargarDados } from "./batalla/BatallaDados";
import { useBatalla, useBatallaRemota } from "./batalla/useBatalla";
import { guardarUIs, leerUIs } from "./persistirUI";
import { BarraFase } from "./BarraFase";
import { BotonVelocidad } from "./BotonVelocidad";
import { dur } from "../../estado/velocidad";
import { GirarTelefono } from "./GirarTelefono";
import { ataqueBot } from "./ataqueBot";
import { CanjeCartas } from "./CanjeCartas";
import { origenesDeAtaque, ultimoCanje } from "./efectosMapa";
import { TarjetaJugador } from "./TarjetaJugador";
import { TarjetaInferior } from "./TarjetaInferior";
import { CalculoEjercitos, type FilaCalculo } from "./CalculoEjercitos";
import { ConfirmarPais, RuedaPais } from "./RuedaPais";
import { COLOR_NEUTRAL, infoColor } from "../colores";
import { sonar } from "../../audio/efectos";
import { primerTurno, ultimoCambioTurno } from "./cambioTurno";
import { mapaInicio } from "./inicio/mapaInicio";
import { PresentacionInicio } from "./inicio/PresentacionInicio";
import { usePresentacion } from "./inicio/usePresentacion";
import { useSiluetasCartas } from "./cartas/siluetasCartas";
import { estadoMapa, estadoPoder, resaltarPelea } from "./estadoMapa";
import { FranjaCombate } from "./FranjaCombate";
import { FuerzasCombate } from "./FuerzasCombate";
import { PanelAjustes } from "./PanelAjustes";
import { CartelEliminado, useEliminaciones, VentanaEliminado } from "./Eliminacion";
import { hayTransicion, TransicionTurno, type JugadorTransicion } from "./TransicionTurno";
import { useSonidos } from "./useSonidos";
import { fuerzasDe } from "../../audio/ambiente";
import { useAmbiente } from "../useAmbiente";
import { BotonPrincipal } from "./BotonPrincipal";
import { PanelAcciones, type ExtrasPanel } from "./PanelAcciones";
import { PanelCartas } from "./PanelCartas";
import { IconoHud } from "../iconos/IconoHud";
import { EsperaPreparacion } from "./EsperaPreparacion";
import { SeccionPartida, textoTiempo } from "./SeccionPartida";
import { NOTICIA_MS, useAvisosConexion } from "./useAvisosConexion";
import { VotacionAusente } from "./VotacionAusente";
import { PanelJugadores } from "./PanelJugadores";
import { PanelBonos } from "./PanelBonos";
import { Apuntado, BarraPoderes } from "./BarraPoderes";
import {
  AL_APUNTAR,
  poderDelLugar,
  poderesDe,
  proteccion,
  puertoHacia,
  textoDelLugar,
  trasElMisil,
  usable,
  EXPLICACION,
  type NombrePoder,
  type PoderUsable,
} from "./poderes";
import { ultimaDinamica, ultimoTraslado, vaPorMar } from "./dinamicasMapa";
import { PanelMision } from "./PanelMision";
import { Plazo } from "./Plazo";
import { Registro } from "./Registro";
import {
  ataqueRecibido,
  eliminacionDelTurno,
  resumirTirada,
  robaCarta,
  type ResumenTirada,
} from "./resumen";
import { crearNombres, describirMision, lineaEstado } from "./textos";
import { autoActivo } from "../../ayudaAuto";
import "./partida.css";

type PanelLateral = "chat" | "jugadores" | "bonos" | "cartas" | "mision";

/** La sesión local, si es capaz de mover a los bots (la de pruebas puede no serlo). */
type SesionConBots = Sesion & { jugarBots?: (o?: OpcionesJugarBots) => Promise<number> };

export interface PartidaProps {
  /** Opciones para los bots (las pruebas usan `{ sinPausa: true }`). */
  opcionesBots?: OpcionesJugarBots;
  /** Ventana (ms) en la que un segundo toque de tirada se ignora (doble toque); las pruebas la ponen a 0. */
  antiReboteMs?: number;
}

/**
 * Ayuda de desarrollo documentada (no afecta a la partida normal): con `?auto=1` en la dirección,
 * los bots juegan sin pausa y aparece el botón «Auto (desarrollo)» que pasa al humano a bot.
 */
const OPCIONES_AUTO: OpcionesJugarBots = { sinPausa: true };
/** Reloj para los manejadores de eventos (fuera del componente: el compilador de React no lo confunde con render). */
const ahora = () => Date.now();

/** Pantalla de partida: conecta la sesión, el flujo del turno, el mapa y los paneles. */
/** Pantalla ancha (PC): el mapa llena la pantalla y se puede «estirar» el borde. */
function useEsAncha(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia?.("(min-width: 900px)");
      m?.addEventListener("change", cb);
      return () => m?.removeEventListener("change", cb);
    },
    () => window.matchMedia?.("(min-width: 900px)").matches ?? false,
    () => false,
  );
}

/** Hacia dónde van las tropas según el reparto elegido (0: no se mueve nada). */
function flechaMovida({ origen, destino }: { origen: string; destino: string }, n: number) {
  if (n === 0) return [];
  const [desde, hasta] = n > 0 ? [origen, destino] : [destino, origen];
  return [{ desde, hasta, tipo: "movida" as const }];
}

export function Partida({ opcionesBots, antiReboteMs = 300 }: PartidaProps = {}) {
  const sesion = useApp((s) => s.sesion);
  const partida = useApp((s) => s.partida);
  const irAInicio = useApp((s) => s.irAInicio);
  if (!sesion || !partida) {
    return (
      <main className="pantalla partida-vacia">
        <h1>Partida</h1>
        <p>No hay ninguna partida en curso.</p>
        <button type="button" className="boton primario" onClick={irAInicio}>
          Volver al inicio
        </button>
      </main>
    );
  }
  if (sesion.vista(partida.local ?? "").publico.reinos) {
    return <PartidaReinos sesion={sesion} partida={partida} opcionesBots={opcionesBots} />;
  }
  return (
    <PartidaActiva
      sesion={sesion}
      partida={partida}
      opcionesBots={opcionesBots}
      antiReboteMs={antiReboteMs}
    />
  );
}

function PartidaActiva({
  sesion,
  partida,
  opcionesBots: opcionesProp,
  antiReboteMs,
}: {
  sesion: Sesion;
  partida: DatosPartida;
  opcionesBots: OpcionesJugarBots | undefined;
  antiReboteMs: number;
}) {
  const ancha = useEsAncha();
  const irAResultados = useApp((s) => s.irAResultados);
  const irAInicio = useApp((s) => s.irAInicio);
  const pasarABot = useApp((s) => s.pasarABot);
  const auto = useMemo(() => autoActivo(), []);
  const opcionesBots = auto ? (opcionesProp ?? OPCIONES_AUTO) : opcionesProp;
  const nombres = useMemo(() => crearNombres(partida.mapa), [partida.mapa]);
  const jugadores = useMemo(
    () => partida.jugadores.map((j) => ({ id: j.id, bot: j.bot })),
    [partida.jugadores],
  );
  const humanos = jugadores.filter((j) => !j.bot);

  // La sesión avisa tras cada acción aceptada: `version` fuerza el repintado.
  const almacen = useMemo(() => {
    let n = 0;
    return {
      suscribir: (cb: () => void) =>
        sesion.suscribir(() => {
          n++;
          cb();
        }),
      version: () => n,
    };
  }, [sesion]);
  const version = useSyncExternalStore(almacen.suscribir, almacen.version);

  // Un EstadoUI por jugador (lo pendiente de uno no pasa a otro).
  // En línea se guarda por sala: recargar o volver de otra app no pierde lo colocado sin confirmar.
  const codigoSala = useApp((s) => s.sala?.codigo ?? null);
  const [uis, setUis] = useState<Record<PlayerId, EstadoUI>>(() => leerUIs(codigoSala));
  /** Copia al día de `uis` para los manejadores (dos toques seguidos ven lo que dejó el primero). */
  const uisRef = useRef(uis);
  const guardarUI = (id: PlayerId, nuevo: EstadoUI): void => {
    uisRef.current = { ...uisRef.current, [id]: nuevo };
    setUis(uisRef.current);
    guardarUIs(codigoSala, uisRef.current);
  };
  /** La partida viene de «Continuar»: lo pendiente de confirmar no se guardó. */
  const [avisoRecarga, setAvisoRecarga] = useState(() => useApp.getState().restaurada);
  /** Último humano que pulsó «Soy …» en la pantalla de relevo. */
  const [confirmado, setConfirmado] = useState<PlayerId | null>(null);
  const [panel, setPanel] = useState<PanelLateral | null>(null);
  const [ajustes, setAjustes] = useState(false);
  /** Vista de zonas (el mapa pintado por bono) y la zona elegida en ella. */
  const [zonas, setZonas] = useState<{ elegida: string | null } | null>(null);
  const listaZonas = useMemo(() => continentesDelMapa(partida.mapa), [partida.mapa]);
  /** Vista de la misión en el mapa y la parte elegida. */
  const [mision, setMision] = useState<{ elegida: string | null } | null>(null);
  /** Repinta al guardar la carta (lo visto se recuerda en el navegador). */
  const [, setCartaGuardada] = useState<string | null>(null);
  const remota = comoRemota(sesion);
  const chat = useChatNuevo(remota, panel === "chat");
  /** Poder que se está apuntando en el mapa (ADR-0048), el objetivo ya tocado y el arsenal elegido. */
  const [apuntando, setApuntando] = useState<{
    nombre: PoderUsable;
    objetivo: string | null;
    desde?: string | undefined;
  } | null>(null);
  /** Aviso corto sobre los poderes: `donde` parpadea en el mapa y, con `foco`, la cámara va allí. */
  const [nota, setNota] = useState<{
    texto: string;
    donde?: readonly string[];
    foco?: boolean;
  } | null>(null);
  useEffect(() => {
    if (nota === null) return;
    const id = window.setTimeout(() => setNota(null), 4500);
    return () => window.clearTimeout(id);
  }, [nota]);
  /** Nombres de los territorios sobre el mapa (apagados de entrada: se ven feos al acercar). */
  const [verNombres, setVerNombres] = useState(false);
  /** Paso en el que el jugador invirtió la visibilidad por defecto del menú de acciones. */
  /** Territorio bajo el cursor (solo con ratón): ahí aparece el selector sin necesidad de clic. */
  const [hover, setHover] = useState<{ id: string; circulo: boolean } | null>(null);
  /** Cálculo de ejércitos ya mostrado (clave del turno o de la colocación inicial). */
  // Un conjunto: en la colocación por turnos con varios humanos el visor se alterna y cada uno ve
  // su cálculo una sola vez, no en cada ronda.
  const [calculoHecho, setCalculoHecho] = useState<ReadonlySet<string>>(() => new Set());
  const [aviso, setAviso] = useState<string | null>(null);
  /** Algo que decidió el servidor (plazo agotado, un bot juega por alguien): se lee arriba unos segundos. */
  const [noticia, setNoticia] = useState<string | null>(null);
  useEffect(() => {
    if (noticia === null) return;
    const t = window.setTimeout(() => setNoticia(null), NOTICIA_MS);
    return () => window.clearTimeout(t);
  }, [noticia]);
  /** Resultado de la última tirada, de quien sea (se olvida al cambiar de objetivo o de turno). */
  // Batalla con dados 3D en curso (se omite sin WebGL o si se pide menos movimiento).
  // Ataque automático tirada a tirada (ver despachar): el estado pinta «Detener»; la ref, la lógica.
  const [ataqueAuto, setAuto] = useState<{ origen: string; destino: string; parar: number } | null>(
    null,
  );
  const autoRef = useRef<{ origen: string; destino: string; parar: number } | null>(null);
  // Fila del cálculo que se está explicando (sus territorios parpadean).
  const [filaCalculo, setFilaCalculo] = useState<number | null>(null);
  const [tirada, setTirada] = useState<{ turno: number; resumen: ResumenTirada } | null>(null);
  /** Quien terminó su turno con una carta robada y aún no lo vio (solo se dice que robó, no cuál). */
  const [robo, setRobo] = useState<PlayerId | null>(null);
  /** Los bots fallaron: la partida no avanza sola y hay que avisar. */
  const [falloBots, setFalloBots] = useState(false);
  /** Instante del último envío de tirada (para el doble toque). */
  const ultimaTirada = useRef(0);
  const principal = useRef<(() => void) | null>(null);
  /** Envío diferido de lo colocado en línea (ver `despachar`) y el despachador vigente. */
  const volcado = useRef<ReturnType<typeof setTimeout> | null>(null);
  const despacharRef = useRef<((e: EventoUI, reintento?: number) => void) | null>(null);
  /** ¿Hay acción principal disponible? (habilita «Siguiente» de la barra de fases). */
  const [hayPrincipal, setHayPrincipal] = useState(false);
  const camara = useRef<CamaraControl>(null);
  const manejadores = useRef<ManejadoresAtajos>({});

  const decide = sesion.quienDecide();
  // Modo remoto (`local`): este dispositivo es un solo asiento (o espectador, `""`): sin relevo.
  const remoto = partida.local !== undefined;
  /** Solo mira: sin asiento (`local` vacío). No ve cartas ni misiones de nadie ni tiene acciones. */
  const espectador = remoto && partida.local === "";
  const humano = remoto ? partida.local || null : humanoQueDecide(decide, jugadores, confirmado);
  const relevo = !remoto && necesitaRelevo(confirmado, humano, jugadores);
  const visor: PlayerId =
    partida.local ?? humano ?? confirmado ?? humanos[0]?.id ?? partida.jugadores[0]?.id ?? "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const vista = useMemo(() => sesion.vista(visor), [sesion, visor, version]);
  /** Anfitrión de una partida en línea: en Ajustes puede cambiar cosas de la partida. */
  const esAnfitrion = remoto && vista.publico.players[visor]?.isHost === true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const registro = useMemo(() => sesion.eventos(), [sesion, version]);
  const fin = vista.publico.status === "GAME_OVER";
  // Quien juega ahora: el jugador de turno; en la preparación, quien debe colocar (por turnos, uno solo).
  const actorAhora: PlayerId = vista.publico.status.startsWith("SETUP")
    ? (decide.includes(visor) ? visor : decide[0]) || vista.publico.turnOrder[0] || visor
    : (vista.publico.currentPlayer ?? visor);
  // Cambio de turno: la franja del jugador que empieza (y la carta que ganó el anterior, ADR-0030). El
  // turno con el que se abre la pantalla no se anuncia.
  const cambio = useMemo(
    () => ultimoCambioTurno(registro) ?? primerTurno(vista.publico),
    [registro, vista],
  );
  const [turnoVisto, setTurnoVisto] = useState(() => cambio?.clave ?? null);
  // Las tropas que movió quien termina se ven llegar antes de anunciar al siguiente.
  const traslado = useMemo(() => ultimoTraslado(registro, vista), [registro, vista]);
  const [trasladoVisto, setTrasladoVisto] = useState(() => traslado?.clave ?? null);
  const claveTraslado =
    traslado !== null && traslado.clave !== trasladoVisto && !fin && hayTransicion()
      ? traslado.clave
      : null;
  const trasladando = claveTraslado !== null;
  // La presentación del principio (ADR-0050); al acabar se anuncia quién empieza.
  const [mapaCargado, setMapaCargado] = useState(false);
  const { ahora: presentacion, saltar: saltarPresentacion } = usePresentacion(
    vista.publico,
    { tapada: relevo, lista: mapaCargado },
    () => setTurnoVisto(null),
  );
  const origenes = useMemo(() => origenesDeAtaque(registro), [registro]);
  const canje = useMemo(() => ultimoCanje(registro), [registro]);
  const [canjeVisto, setCanjeVisto] = useState(() => canje?.clave ?? null);
  const siluetas = useSiluetasCartas(partida.mapa);
  // En línea, al cambiar de jugador durante la preparación (territorios, cuartel, ejércitos por turnos) sale
  // la misma franja central del cambio de turno, con el rótulo de lo que toca (ya no se abre la ventana de jugadores).
  const enJuego = vista.publico.status !== "LOBBY" && !fin;
  const claveAviso = `${vista.publico.status}-${actorAhora}`;
  const [avisoVisto, setAvisoVisto] = useState<string | null>(null);
  const avisoPreparacion =
    remoto &&
    enJuego &&
    avisoVisto !== claveAviso &&
    // Todos a la vez (en secreto) no hay turnos: solo se avisa a quien mira de que le toca colocar.
    // Elegir territorios sí va por turnos, también en secreto.
    (actorAhora === visor ||
      vista.publico.status === "SETUP_CLAIM" ||
      vista.publico.config.initialPlacement !== "simultaneous") &&
    !(vista.publico.status === "IN_TURN" && hayTransicion())
      ? { clave: claveAviso, jugador: actorAhora }
      : null;
  // En toda la preparación (eligiendo o colocando por turnos), no solo al elegir.
  const avisoAjenoAlElegir =
    vista.publico.status.startsWith("SETUP_") &&
    avisoPreparacion !== null &&
    avisoPreparacion.jugador !== visor;
  const rotuloPreparacion =
    vista.publico.status === "SETUP_CLAIM"
      ? "Elegir territorios"
      : vista.publico.status === "SETUP_HQ"
        ? "Elegir cuartel general"
        : vista.publico.status === "SETUP_PLACE"
          ? "Colocar ejércitos"
          : undefined;

  // Partida en línea: el servidor no devuelve los eventos al enviar, llegan después. Una carta
  // robada por mi asiento (solo el hecho, nunca cuál) activa «Robaste una carta»; el contador de
  // eventos de la sesión evita repetirlo tras reconectar (un `sync` no cuenta como eventos nuevos).
  const contadorEventos = sesion.contadorEventos?.();
  const vistos = useRef(contadorEventos);
  useEffect(() => {
    if (contadorEventos === undefined) return;
    const nuevos = contadorEventos - (vistos.current ?? contadorEventos);
    vistos.current = contadorEventos;
    if (nuevos > 0 && robaCarta(registro.slice(-nuevos), visor)) setRobo(visor);
    // Se acabó el plazo de alguien: el sistema jugó por él. Se avisa para que nadie se quede
    // esperando algo que ya no ocurrirá.
    if (nuevos > 0) {
      const suplido = registro.slice(-nuevos).find((e) => e.type === "PLAYER_SUBSTITUTED");
      if (suplido && suplido.type === "PLAYER_SUBSTITUTED") {
        const quien = vista.publico.players[suplido.player]?.name ?? "Un jugador";
        setNoticia(
          suplido.by === "bot"
            ? `Un bot juega por ${quien} hasta que vuelva.`
            : `Se saltan los turnos de ${quien} hasta que vuelva.`,
        );
      }
      const cambiado = registro.slice(-nuevos).find((e) => e.type === "CONFIG_CHANGED");
      if (cambiado && cambiado.type === "CONFIG_CHANGED") {
        setNoticia(`Tiempo por turno: ${textoTiempo(cambiado.turnTimerSeconds).toLowerCase()}.`);
      }
      const agotado = registro.slice(-nuevos).find((e) => e.type === "TURN_TIMED_OUT");
      if (agotado && agotado.type === "TURN_TIMED_OUT") {
        const quien = vista.publico.players[agotado.player]?.name ?? "Un jugador";
        setNoticia(
          agotado.player === visor
            ? "Se acabó tu plazo: el sistema colocó tus ejércitos."
            : vista.publico.players[agotado.player]?.substitute === "skip"
              ? `Se saltó el turno de ${quien}.`
              : `Se acabó el plazo de ${quien}: el sistema jugó por él.`,
        );
      }
    }
  }, [contadorEventos, registro, visor, vista]);

  useAvisosConexion(vista.publico, visor, setNoticia);

  const finalizada = registro[registro.length - 1];
  const gane = finalizada?.type === "GAME_OVER" && finalizada.winner === visor;

  // Tras cada acción, si le toca a un bot, se le deja jugar (una sola ejecución a la vez).
  useEffect(() => {
    const s = sesion as SesionConBots;
    if (typeof s.jugarBots !== "function") return;
    s.jugarBots(opcionesBots).catch((e: unknown) => {
      console.error("Partida: fallo al mover a los bots", e);
      setFalloBots(true);
    });
  }, [sesion, version, opcionesBots]);

  // Paso con el que se abrió la pantalla: si era el inicio del turno, no había nada pendiente que descartar.
  const [pasoAlCargar] = useState(() => pasoActual(sesion.vista(visor), crearEstadoUI()).tipo);
  const ui = alinear(uis[visor] ?? crearEstadoUI(), vista);
  const paso = pasoActual(vista, ui);
  // El aviso de recarga solo tiene sentido donde se coloca.
  const hayColocacion = paso.tipo === "refuerzo" || paso.tipo === "colocar-inicial";
  useEffect(() => precargarDados(), []);
  useEffect(() => {
    if (useApp.getState().restaurada) useApp.setState({ restaurada: false }); // se avisa una sola vez
  }, []);
  const resalte = resaltados(paso, vista);
  const estado = estadoMapa(vista, ui, paso, resalte);
  // Mi capital elegida, visible solo para mí mientras coloco (las demás siguen ocultas).
  const yoVisor = vista.publico.players[visor];
  const miCapital = vista.capital;
  if (miCapital && yoVisor && (remoto ? !espectador : humano !== null || humanos.length === 1)) {
    const e = estado[miCapital];
    if (e) estado[miCapital] = { ...e, cuartel: infoColor(yoVisor.color).css };
  }

  // En línea la batalla se abre al llegar los eventos (también para quien defiende); en local, en despachar.
  const {
    batalla,
    abrir: abrirBatalla,
    cerrar: cerrarBatalla,
    cerrarTodo: cerrarBatallas,
  } = useBatalla(sesion, visor);
  useBatallaRemota({
    contadorEventos,
    registro,
    visor,
    estado,
    alLlegar: (resumen, atacante, defensor, estadoAntes) => {
      setTirada({ turno: vista.publico.turn, resumen });
      abrirBatalla(resumen, atacante, defensor, estadoAntes);
    },
  });
  const hayBatalla = batalla !== null;
  // Poderes (ADR-0048): los de quien mira, y el que esté apuntando en el mapa.
  const poderes =
    !espectador && !fin && (remoto || humano === visor) ? poderesDe(vista, nombres.territorio) : [];
  const poderApuntado =
    apuntando && !hayBatalla && !relevo
      ? poderes.find((p) => p.nombre === apuntando.nombre && p.estado === "listo")
      : undefined;
  const mira = apuntando && poderApuntado ? { ...poderApuntado, nombre: apuntando.nombre } : null;
  // Una batalla se ve siempre con el mapa normal.
  const viendoZonas = zonas !== null && !hayBatalla && !fin;
  // Las cartas y la misión son privadas: solo con un humano al mando (o si es el único humano).
  const verPrivado = remoto ? !espectador : humano !== null || humanos.length === 1;
  const infoMision = misionEnMapa(vista, listaZonas);
  const viendoMision = mision !== null && infoMision !== null && verPrivado && !hayBatalla && !fin;
  const cartaPendiente =
    infoMision !== null &&
    vista.mision !== null &&
    verPrivado &&
    !fin &&
    !misionVista(codigoSala, visor, vista.mision.id);
  function guardarCarta(): void {
    if (!vista.mision) return;
    marcarMisionVista(codigoSala, visor, vista.mision.id);
    setCartaGuardada(`${visor}-${vista.mision.id}`);
  }
  function verMision(): void {
    guardarCarta();
    setPanel(null);
    setZonas(null);
    setMision({ elegida: null });
  }
  // Eliminaciones (ADR-0030): el cartel sale al acabar de verse la batalla. «Es mía» en línea si es mi
  // asiento; en un mismo dispositivo, si ya no queda ningún humano jugando.
  const eliminaciones = useEliminaciones(registro, vista.publico, (id) =>
    remoto
      ? id === visor
      : humanos.some((h) => h.id === id) &&
        humanos.every((h) => vista.publico.players[h.id]?.eliminated),
  );
  const cartelEliminado = !hayBatalla && !fin ? eliminaciones.pendiente : null;
  const nombreDe = (id: PlayerId): string => vista.publico.players[id]?.name ?? id;
  const yoEliminado = remoto && !espectador && vista.publico.players[visor]?.eliminated === true;
  useEffect(() => {
    // Primero acaba la última batalla y se ve un momento el mapa final; después, los resultados.
    if (!fin || hayBatalla) return;
    const terminar = () => {
      sonar(gane ? "victoria" : "derrota");
      irAResultados();
    };
    if (!hayTransicion()) return terminar();
    const id = window.setTimeout(terminar, 1600);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fin, hayBatalla, irAResultados]);

  const trasladoTapado = hayBatalla || relevo || zonas !== null || mision !== null;
  useEffect(() => {
    if (claveTraslado === null || trasladoTapado) return;
    const id = window.setTimeout(() => setTrasladoVisto(claveTraslado), dur(ESPERA_TRASLADO_MS));
    return () => window.clearTimeout(id);
  }, [claveTraslado, trasladoTapado]);

  // Dados rotos en la tirada que se está viendo: los números del combate bajan con cada uno.
  const [bajas, setBajas] = useState({ clave: 0, a: 0, d: 0 });
  // Lo que hacen los demás (bots; en línea, también los otros jugadores): la flecha con la mira de
  // su ataque, explosiones donde se pierden ejércitos y «+n» donde colocan. Lo propio no: ya se ve.
  const deBot = ataqueBot(registro, (p) => p !== humano);
  const { publico: p0 } = vista;
  const fuerzas = useMemo(() => fuerzasDe(p0), [p0]);
  // Neutra en la preparación y en la primera ronda (`round` cuenta las rondas ya completas).
  useAmbiente(fuerzas, p0.currentPlayer ?? visor, p0.status !== "IN_TURN" || (p0.round ?? 0) < 1);
  useSonidos({
    fase: etapaDePaso(paso, vista.publico.phase).actual,
    menuAbierto: panel !== null || ajustes,
    luchando: batalla !== null || ataqueAuto !== null,
    deBot,
  });

  /** Procesa un evento de la interfaz con la Vista de ahora mismo y envía lo que devuelva el reductor. */
  function despachar(evento: EventoUI, reintento = 0): void {
    if (relevo || humano === null) return; // CA-2: nadie actúa durante el relevo ni en turno de un bot
    // «Hasta ganar» / «Hasta quedarme con n» con dados 3D: tirada a tirada, cada una con su animación,
    // y se puede detener (ADR-0029). Sin 3D (pruebas, equipos viejos) va de una vez (AUTO_ATTACK).
    if ((evento.tipo === "hastaGanar" || evento.tipo === "hastaQuedarme") && hayWebGL()) {
      const v0 = sesion.vista(visor);
      const p0 = pasoActual(v0, alinear(uisRef.current[visor] ?? crearEstadoUI(), v0));
      if (p0.tipo !== "ataque-opciones") return;
      const parar = evento.tipo === "hastaGanar" ? 1 : evento.n;
      if ((v0.publico.territories[p0.origen]?.armies ?? 0) <= parar) return;
      const a = { origen: p0.origen, destino: p0.destino, parar };
      autoRef.current = a;
      setAuto(a);
      despachar({ tipo: "tirarUnaVez" });
      return;
    }
    if (evento.tipo !== "tirarUnaVez" && autoRef.current) detenerAuto();
    // Doble toque: un segundo «Tirar» / «Hasta…» a continuación del primero se ignora.
    const esTirada =
      evento.tipo === "tirarUnaVez" ||
      evento.tipo === "hastaGanar" ||
      evento.tipo === "hastaQuedarme";
    if (esTirada && ahora() - ultimaTirada.current < antiReboteMs) return;
    const v = sesion.vista(visor);
    const antes = alinear(uisRef.current[visor] ?? crearEstadoUI(), v);
    // Mientras se espera que el servidor aplique lo enviado no se acepta colocar más (unos ms).
    if (
      antes.enviado !== undefined &&
      (evento.tipo === "confirmar" ||
        evento.tipo === "deshacer" ||
        evento.tipo === "sumar" ||
        evento.tipo === "restar" ||
        evento.tipo === "todosAqui" ||
        evento.tipo === "autoNeutrales")
    ) {
      // El toque no se pierde: se repite en cuanto el servidor aplique lo anterior (o a los 3 s).
      if (reintento < 20) setTimeout(() => despacharRef.current?.(evento, reintento + 1), 150);
      return;
    }
    const r = reducirUI(antes, evento, v);
    // Con bots en la partida, al terminar de colocar los propios los neutrales se reparten solos
    // (al azar, como un bot); sigue haciendo falta confirmar, y «Deshacer» lo quita.
    // Solo justo al poner el último propio: si después quita un neutral, no se le vuelve a repartir.
    if (jugadores.some((j) => j.bot) && r.enviar.length === 0) {
      const p1 = pasoActual(v, antes);
      const p2 = pasoActual(v, r.ui);
      const acabaDeTerminar = p1.tipo === "colocar-inicial" && p1.faltan > 0;
      if (acabaDeTerminar && p2.tipo === "colocar-inicial" && p2.faltan === 0 && p2.neutrales > 0) {
        r.ui = reducirUI(r.ui, { tipo: "autoNeutrales" }, v).ui;
      }
    }
    guardarUI(visor, r.ui);
    if (evento.tipo === "sumar") sonar("tropas", 1);
    else if (evento.tipo === "todosAqui" || evento.tipo === "confirmarMover") sonar("tropas", 12);
    else if (evento.tipo === "restar" || evento.tipo === "deshacer") sonar("retirar");
    else if (evento.tipo === "elegirCantidad") sonar("contador", evento.n);
    // En línea cada colocación se envía casi al instante (se agrupan los toques seguidos): los demás
    // ven subir el número en tiempo real. Hasta «Finalizar» se puede retirar (UNPLACE).
    if (
      remoto &&
      v.publico.status === "SETUP_PLACE" &&
      (evento.tipo === "sumar" ||
        evento.tipo === "restar" ||
        evento.tipo === "todosAqui" ||
        evento.tipo === "deshacer" ||
        evento.tipo === "autoNeutrales")
    ) {
      if (volcado.current !== null) clearTimeout(volcado.current);
      volcado.current = setTimeout(() => {
        volcado.current = null;
        despacharRef.current?.({ tipo: "volcar" });
      }, 450);
    }
    setAviso(null);
    setRobo(null);
    if (
      evento.tipo === "cancelar" ||
      evento.tipo === "tocarTerritorio" ||
      evento.tipo === "elegirAtacar" ||
      evento.tipo === "elegirMoverTropas"
    ) {
      setTirada(null); // otro objetivo: el resultado anterior ya no viene al caso
    }
    const nuevos: GameEvent[] = [];
    for (const accion of r.enviar) {
      const res = sesion.enviar(visor, accion);
      if (res.ok && res.descartada) {
        // Había otra jugada en vuelo: no salió. Se deja la pantalla como estaba y, si era el envío
        // de lo colocado, se reintenta enseguida (si no, lo mostrado nunca llegaría al servidor).
        guardarUI(visor, antes);
        if (evento.tipo === "volcar") {
          volcado.current = setTimeout(() => {
            volcado.current = null;
            despacharRef.current?.({ tipo: "volcar" });
          }, 400);
        }
        return;
      }
      if (!res.ok) {
        guardarUI(visor, crearEstadoUI(contextoDe(sesion.vista(visor))));
        setAviso(
          "La jugada no se pudo aplicar y se ha restaurado la pantalla. Inténtalo de nuevo.",
        );
        break;
      }
      nuevos.push(...res.eventos);
    }
    if (esTirada && r.enviar.length > 0) ultimaTirada.current = ahora();
    if (r.enviar.length > 0) {
      const resumen = resumirTirada(nuevos);
      setTirada(resumen ? { turno: v.publico.turn, resumen } : null);
      if (resumen) {
        abrirBatalla(resumen, visor, v.publico.territories[resumen.destino]?.owner, estado);
      }
      if (robaCarta(nuevos, visor)) setRobo(visor);
    }
  }

  useEffect(() => {
    despacharRef.current = despachar;
  });
  // El envío diferido solo se cancela al salir de la partida (no en cada render).
  useEffect(
    () => () => {
      if (volcado.current !== null) clearTimeout(volcado.current);
    },
    [],
  );

  /** Tras la animación de una tirada automática: la siguiente, o se acaba (conquista, límite, otro paso). */
  function seguirAuto(): void {
    const a = autoRef.current;
    if (!a) return;
    const v = sesion.vista(visor);
    const p = pasoActual(v, alinear(uisRef.current[visor] ?? crearEstadoUI(), v));
    const quedan = v.publico.territories[a.origen]?.armies ?? 0;
    if (
      p.tipo === "ataque-opciones" &&
      p.origen === a.origen &&
      p.destino === a.destino &&
      quedan > a.parar
    ) {
      window.setTimeout(() => {
        if (autoRef.current === a) despachar({ tipo: "tirarUnaVez" });
      }, dur(250));
    } else detenerAuto();
  }
  function detenerAuto(): void {
    autoRef.current = null;
    setAuto(null);
  }

  /** Abre la vista de zonas (o cambia la elegida). */
  function usarPoder(nombre: PoderUsable, objetivo: string): void {
    setApuntando(null);
    setNota(null);
    if (nombre === "puerto") {
      const puerto = puertoHacia(vista, objetivo);
      if (puerto === null) return;
      // Desde aquí es un ataque como otro cualquiera: origen el puerto, destino la costa tocada.
      despachar({ tipo: "cancelar" });
      despachar({ tipo: "tocarTerritorio", id: puerto });
      despachar({ tipo: "tocarTerritorio", id: objetivo });
      return;
    }
    const r = sesion.enviar(
      visor,
      nombre === "misil"
        ? { type: "BOMB", territory: objetivo, ...(salida !== null ? { from: salida } : {}) }
        : { type: "SHIELD", territory: objetivo },
    );
    if (!r.ok) setAviso("La jugada no se pudo aplicar. Inténtalo de nuevo.");
  }

  /** Empieza a apuntar (`desde`: el arsenal tocado en el mapa) o, si no se puede, dice por qué. */
  function pulsarPoder(nombre: NombrePoder, desde?: string): void {
    const p = poderes.find((x) => x.nombre === nombre);
    if (!p) return;
    sonar("toque");
    if (p.estado !== "listo" || !usable(nombre)) {
      setApuntando(null);
      setNota({
        texto: p.motivo,
        donde: p.protege ?? p.lugares,
        foco: p.protege !== undefined,
      });
      return;
    }
    setNota(null);
    setApuntando(
      apuntando?.nombre === nombre && desde === undefined
        ? null
        : { nombre, objetivo: null, desde },
    );
  }

  function verZona(id: string | null): void {
    aprender("zonas");
    setApuntando(null);
    setPanel(null);
    setMision(null);
    setZonas({ elegida: id });
  }

  /** Cambia el objetivo sin dejar de apuntar. */
  function apuntar(objetivo: string | null): void {
    setApuntando((a) => a && { ...a, objetivo });
  }

  function alToque(id: string | null): void {
    if (viendoMision) {
      const parte = infoMision.partes.find((p) => id !== null && p.territorios.includes(id));
      setMision({ elegida: parte && parte.id !== mision.elegida ? parte.id : null });
      return;
    }
    if (viendoZonas) {
      const z = id === null ? null : nombres.continenteDe(id);
      setZonas({ elegida: z === zonas?.elegida ? null : z });
      return;
    }
    if (mira) {
      if (id !== null && mira.objetivos.includes(id)) {
        sonar("toque");
        if (mira.nombre === "puerto") usarPoder("puerto", id);
        else apuntar(id);
        return;
      }
      const porque = id !== null && mira.nombre === "misil" ? proteccion(vista, id, "misil") : null;
      if (porque !== null) setNota({ texto: porque });
      else if (elegido !== null) apuntar(null);
      else setApuntando(null);
      return;
    }
    if (id === null) {
      despachar({ tipo: "tocarTerritorio", id: null });
      return;
    }
    const r = resalte[id];
    // Lo ya colocado está apagado cuando tocan los neutrales, pero se puede tocar para quitarlo.
    const quitable = paso.tipo === "colocar-inicial" && colocadoEn(vista, ui, id) > 0;
    if (r === "elegible" || r === "destino" || quitable) {
      sonar("toque");
      despachar({ tipo: "tocarTerritorio", id });
    } else {
      // Tocar un sitio en el que no se puede jugar: si está protegido, o qué lugar especial es.
      const lugar = poderDelLugar(vista, id);
      const texto =
        proteccion(vista, id, "ataque") ??
        (lugar === null ? null : `${textoDelLugar(vista, id)}. ${EXPLICACION[lugar]}`);
      if (texto !== null) setNota({ texto });
    }
  }

  const cancelar = (): void => {
    if (ajustes) setAjustes(false);
    else if (mira) setApuntando(null);
    else if (viendoZonas) setZonas(null);
    else if (viendoMision) setMision(null);
    else if (panel !== null) setPanel(null);
    else if (paso.tipo === "canje" && !paso.obligatorio) despachar({ tipo: "ahoraNo" });
    else if (paso.tipo.startsWith("ataque-") || paso.tipo.startsWith("mover-")) {
      despachar({ tipo: "cancelar" }); // lo mismo que el botón «Cancelar» del panel
    } else despachar({ tipo: "tocarTerritorio", id: null });
  };

  /** ✕ sobre el territorio: se deja de mover y se vuelve a elegir de dónde salen. */
  const cancelarMover = (): void => {
    despachar({ tipo: "cancelar" });
    despachar({ tipo: "elegirMoverTropas" });
  };

  /** Suma o resta 1 al contador enfocado según el paso (colocar, mover tropas, conquista o «hasta quedarme»). */
  const ajustar = (delta: 1 | -1): void => {
    if (paso.tipo === "ataque-opciones") {
      const n = pararActual(paso, ui, vista);
      if (n !== null) despachar({ tipo: "elegirCantidad", n: n + delta });
    } else if (paso.tipo === "conquista" || paso.tipo === "mover-cantidad") {
      const n = cantidadActual(paso, ui, vista);
      if (n !== null) despachar({ tipo: "elegirCantidad", n: n + delta });
    } else if (selRueda !== null) {
      despachar({ tipo: delta === 1 ? "sumar" : "restar", id: selRueda });
    }
  };

  // Atajos de teclado (SPEC-UX-001 §5.1): los mismos manejadores que los botones; nada durante el relevo.
  const selRueda = ui.seleccion;
  // Con varios humanos, quien terminó su turno ve el aviso de la carta antes de la pantalla de relevo.
  const avisoRobo = !remoto && robo !== null && humanos.length > 1;
  function manejadoresActuales(): ManejadoresAtajos {
    if (avisoRobo) return { principal: () => principal.current?.() };
    if (presentacion && !relevo)
      return { principal: saltarPresentacion, cancelar: saltarPresentacion };
    return relevo || fin
      ? {}
      : {
          principal: () => principal.current?.(),
          cancelar,
          acercar: () => camara.current?.acercar(),
          alejar: () => camara.current?.alejar(),
          vistaGeneral: () => camara.current?.vistaGeneral(),
          deshacer: () => despachar({ tipo: "deshacer" }),
          sumar: () => ajustar(1),
          restar: () => ajustar(-1),
        };
  }
  useEffect(() => {
    manejadores.current = manejadoresActuales();
  });
  useEffect(() => instalarAtajos(() => manejadores.current), []);

  if (avisoRobo) {
    return (
      <main className="pantalla partida">
        <h1 className="solo-lector">Partida</h1>
        <section className="relevo-carta" aria-label="Fin de tu turno">
          <h2 className="panel-titulo">Robaste una carta</h2>
          <p>Ya está en tu mano. No se muestra cuál: los demás no deben verla.</p>
          <BotonPrincipal
            texto="Entendido"
            onClick={() => {
              principal.current = null;
              setRobo(null);
            }}
            registrar={(f) => {
              principal.current = f;
            }}
          />
        </section>
      </main>
    );
  }

  if (relevo && humano !== null) {
    const p = partida.jugadores.find((j) => j.id === humano);
    return (
      <main className="pantalla partida">
        <h1 className="solo-lector">Partida</h1>
        <Relevo
          jugador={{ nombre: p?.nombre ?? humano, color: p?.color ?? "red" }}
          onListo={() => {
            setPanel(null);
            setAviso(null);
            setConfirmado(humano);
          }}
        />
      </main>
    );
  }

  const publico = vista.publico;
  const enPreparacion = publico.status.startsWith("SETUP");
  // Con límite de rondas, lo que importa es cuánto queda de partida.
  const modo = publico.config.mode;
  const textoTurno = enPreparacion
    ? "Preparación"
    : modo.type === "turn-limit" && publico.round !== undefined
      ? `Ronda ${Math.min((publico.round ?? 0) + 1, modo.rounds)} de ${modo.rounds}`
      : `Turno ${publico.turn}`;
  const idActivo = actorAhora;
  const activo = publico.players[idActivo] ?? publico.players[visor];
  // ⚙ «Partida»: en línea la ve el anfitrión; en un mismo dispositivo, solo los dados si hay dos o más.
  const idAnfitrion = publico.turnOrder.find((id) => publico.players[id]?.isHost === true);
  const puedeAjustar =
    !fin && (remoto ? esAnfitrion : humanos.length > 1 && idAnfitrion !== undefined);
  const quienAjusta = remoto ? visor : (idAnfitrion ?? visor);
  const ajustesDePartida = puedeAjustar ? (
    <SeccionPartida
      {...(publico.config.mode.type !== "reinos"
        ? {
            dados: publico.config.defenderDice,
            alCambiarDados: (mode) => {
              sesion.enviar(quienAjusta, { type: "SET_DEFENDER_DICE", mode });
            },
          }
        : {})}
      {...(remoto
        ? {
            tiempo: {
              valor: publico.config.turnTimerSeconds,
              alCambiar: (seconds: number | null) => {
                sesion.enviar(quienAjusta, { type: "SET_TURN_TIMER", seconds });
              },
            },
            turno: {
              nombre: publico.players[actorAhora]?.name ?? "—",
              deTodos:
                publico.status === "SETUP_HQ" ||
                (publico.status === "SETUP_PLACE" &&
                  publico.config.initialPlacement === "simultaneous"),
              alTerminar: () => {
                sesion.enviar(visor, { type: "SKIP_TURN" });
                setAjustes(false);
              },
            },
          }
        : {})}
    />
  ) : null;
  const esperaA =
    decide
      .filter((id) => id !== visor)
      .map((id) => publico.players[id]?.name)
      .filter((n): n is string => n !== undefined)
      .join(" y ") || (enPreparacion ? null : (activo?.name ?? null));
  const hayMisiones = publico.config.mode.type === "secret-missions";
  const tipoPanel: PanelLateral = panel ?? "jugadores";
  const misTerritorios = Object.entries(publico.territories)
    .filter(([, t]) => t.owner === visor)
    .map(([id]) => id);
  const extras: ExtrasPanel = {
    tirada: tirada && tirada.turno === publico.turn ? tirada.resumen : null,
    eliminacion: eliminacionDelTurno(registro, visor),
    eliminacionConquista: eliminacionDelTurno(registro, visor, true),
    ataqueRecibido: paso.tipo === "defensa" ? ataqueRecibido(registro) : null,
    // Con animaciones la carta ya se vio en «Recompensa».
    cartaRobada:
      !hayTransicion() &&
      robo === visor &&
      (paso.tipo === "espera" || paso.tipo === "inicio-turno"),
  };
  // El menú de acciones va oculto al elegir y al colocar (basta el ✓ o el selector del país).
  const eligiendo = paso.tipo === "reclamar" || paso.tipo === "elegir-cuartel";
  const menuEscondido =
    eligiendo ||
    paso.tipo === "colocar-inicial" ||
    paso.tipo === "refuerzo" ||
    paso.tipo === "inicio-turno";
  // «Siguiente» de la barra de fases: termina la fase actual y continúa.
  const enColocacion = paso.tipo === "colocar-inicial" || paso.tipo === "refuerzo";
  const faltan = enColocacion
    ? paso.faltan
    : paso.tipo === "inicio-turno"
      ? paso.refuerzos.total
      : null;

  // De dónde salen los ejércitos: al empezar el turno y en la colocación inicial.
  const claveCalculo =
    paso.tipo === "inicio-turno"
      ? `t${publico.turn}-${visor}`
      : paso.tipo === "colocar-inicial" && paso.faltan > 0
        ? `i-${visor}`
        : null;
  const mostrandoCalculo = claveCalculo !== null && !calculoHecho.has(claveCalculo);
  let filasCalculo: FilaCalculo[] = [];
  let totalCalculo = 0;
  if (paso.tipo === "inicio-turno") {
    const d = paso.refuerzos;
    filasCalculo = [
      { texto: "Territorios", n: d.territorios, territorios: misTerritorios },
      ...d.continentes.map((x) => ({
        texto: nombres.continente(x.id),
        n: x.bono,
        territorios: misTerritorios.filter((t) => nombres.continenteDe(t) === x.id),
      })),
      ...(d.capitales
        ? [
            {
              texto: "Capitales",
              n: d.capitales,
              territorios: misTerritorios.filter((t) =>
                Object.values(publico.headquarters ?? {}).includes(t),
              ),
            },
          ]
        : []),
      ...(d.canje > 0 ? [{ texto: "Canje de cartas", n: d.canje }] : []),
    ];
    totalCalculo = d.total;
  } else if (paso.tipo === "colocar-inicial") {
    let puestos = 0;
    for (const t of Object.values(publico.territories)) if (t.owner === visor) puestos += t.armies;
    filasCalculo = [
      { texto: "Ejércitos iniciales", n: puestos + paso.faltan },
      { texto: "Ya en tus territorios", n: -puestos, territorios: misTerritorios },
    ];
    totalCalculo = paso.faltan;
  }

  // Ataque en 3D: al elegir origen se inclina el mapa hacia él y sus objetivos; al elegir destino
  // gira para dejar el atacante a la izquierda y el defensor a la derecha (con su tarjeta).
  // Mientras el defensor elige sus dados, quien ataca sigue viendo el mismo encuadre (antes la cámara
  // se iba al mapa entero y volvía en cada tirada).
  const esperandoDefensa =
    paso.tipo === "espera" &&
    publico.currentPlayer === visor &&
    publico.pendingDefense !== null &&
    publico.pendingDefense.territory === ui.destino;
  const parAtaque: { origen: string; destino: string } | null = batalla
    ? { origen: batalla.resumen.origen, destino: batalla.resumen.destino }
    : paso.tipo === "ataque-opciones"
      ? { origen: paso.origen, destino: paso.destino }
      : paso.tipo === "conquista" && publico.pendingConquestMove
        ? { origen: publico.pendingConquestMove.from, destino: publico.pendingConquestMove.to }
        : esperandoDefensa && ui.origen !== null && ui.destino !== null
          ? { origen: ui.origen, destino: ui.destino }
          : null;
  // Tres encuadres (ADR-0029): 1) al elegir origen, el origen y sus objetivos; 2) al elegir objetivo,
  // los dos territorios (sin girar: se decide con cuántos dados); 3) solo mientras ruedan los dados (o
  // dura la tirada automática), más cerca, girado (atacante a la izquierda) e inclinado. Al terminar
  // cada tirada se vuelve siempre al 2.
  const luchando =
    parAtaque !== null &&
    (batalla !== null ||
      (ataqueAuto !== null &&
        ataqueAuto.origen === parAtaque.origen &&
        ataqueAuto.destino === parAtaque.destino));
  const ventanaAlto = typeof window === "undefined" ? 600 : window.innerHeight;
  const aire = { sup: Math.min(110, ventanaAlto * 0.22), inf: Math.min(120, ventanaAlto * 0.26) };
  const enfoque3d = parAtaque
    ? luchando
      ? {
          clave: `lucha-${parAtaque.origen}-${parAtaque.destino}`,
          foco: [parAtaque.origen, parAtaque.destino],
          izquierda: parAtaque.origen,
          derecha: parAtaque.destino,
          inclinacion: 45,
          zoomMax: 9,
          margen: { x: 30, sup: aire.sup * 0.6, inf: aire.inf * 0.5 },
          pelea: true,
        }
      : {
          clave: `par-${parAtaque.origen}-${parAtaque.destino}`,
          foco: [parAtaque.origen, parAtaque.destino],
          inclinacion: 0,
          margen: { x: 40, ...aire },
        }
    : paso.tipo === "ataque-destino"
      ? {
          clave: `origen-${paso.origen}`,
          inclinacion: 0,
          foco: [paso.origen, ...destinosAtaque(vista, paso.origen)],
        }
      : null; // al mover tropas no hay acercamiento: el mapa se queda como está
  const flechasPlanas = parAtaque
    ? [{ desde: parAtaque.origen, hasta: parAtaque.destino, tipo: "ataque" as const }]
    : deBot.flecha
      ? [{ desde: deBot.flecha.desde, hasta: deBot.flecha.hasta, tipo: "ataque" as const }]
      : paso.tipo === "ataque-destino"
        ? [
            // Una mira en cada objetivo; la flecha solo hacia el que está bajo el cursor.
            ...destinosAtaque(vista, paso.origen).map((d) => ({
              desde: paso.origen,
              hasta: d,
              tipo: "mira" as const,
            })),
            ...(hover !== null && destinosAtaque(vista, paso.origen).includes(hover.id)
              ? [{ desde: paso.origen, hasta: hover.id, tipo: "apunta" as const }]
              : []),
          ]
        : paso.tipo === "mover-destino"
          ? hover !== null && destinosMover(vista, paso.origen).includes(hover.id)
            ? [{ desde: paso.origen, hasta: hover.id, tipo: "mueve" as const }]
            : []
          : paso.tipo === "mover-cantidad"
            ? flechaMovida(paso, cantidadActual(paso, ui, vista) ?? 0)
            : [];
  // Desde el puerto a una costa lejana no hay flecha: zarpa un barco (ADR-0046).
  const flechas: Flecha[] = flechasPlanas.map((f) =>
    f.tipo !== "mueve" && f.tipo !== "movida" && vaPorMar(vista, f.desde, f.hasta)
      ? { ...f, porMar: true, color: estado[f.desde]?.color ?? COLOR_NEUTRAL }
      : f,
  );
  const duenoRival = batalla
    ? batalla.defensor
    : parAtaque
      ? publico.territories[parAtaque.destino]?.owner
      : undefined;
  const rival =
    parAtaque && duenoRival && duenoRival !== "neutral" ? publico.players[duenoRival] : undefined;

  const elegido =
    mira && apuntando?.objetivo && mira.objetivos.includes(apuntando.objetivo)
      ? apuntando.objetivo
      : null;
  /** El objetivo que se enseña: el tocado o, con ratón, el que está bajo el cursor. */
  const previsto = elegido ?? (hover && mira?.objetivos.includes(hover.id) ? hover.id : null);
  /** De dónde sale: el arsenal tocado (o el primero cargado) o el puerto que llega a esa costa. */
  const salida =
    mira === null || mira.nombre === "escudo"
      ? null
      : mira.nombre === "puerto"
        ? previsto !== null
          ? puertoHacia(vista, previsto)
          : null
        : (mira.listos.find((t) => t === apuntando?.desde) ?? mira.listos[0] ?? null);

  // Mapa de la pelea: el de antes de la tirada, con solo los dos territorios en color.
  const base = batalla?.estadoAntes ?? estado;
  const estadoVisible = presentacion
    ? mapaInicio(base, publico, presentacion)
    : mira
      ? estadoPoder(
          base,
          mira.objetivos,
          mira.nombre === "escudo" ? "elegible" : "objetivo",
          elegido,
          salida,
        )
      : viendoZonas
        ? estadoPorZonas(base, listaZonas, zonas.elegida)
        : viendoMision
          ? estadoMision(base, infoMision, mision.elegida)
          : parAtaque && (luchando || esperandoDefensa)
            ? resaltarPelea(base, [parAtaque.origen, parAtaque.destino])
            : base;
  // Zonas y misión: la cámara encuadra lo elegido dejando libre la franja de abajo.
  const bajo = ventanaAlto <= 500;
  const franja = (inf: number) => ({ x: 30, sup: bajo ? 72 : 96, inf });
  const aireMision = franja(mision?.elegida ? (bajo ? 130 : 180) : bajo ? 70 : 130);
  const aireZonas = franja(bajo ? 180 : 240);
  const enfoque = viendoMision
    ? {
        clave: `mision-${mision.elegida ?? "todo"}`,
        foco: focoMision(infoMision, mision.elegida),
        inclinacion: 0,
        margen: aireMision,
        sinCopia: true,
      }
    : viendoZonas
      ? zonas.elegida === null
        ? null
        : {
            clave: `zona-${zonas.elegida}`,
            foco:
              listaZonas.find((z) => z.id === zonas.elegida)?.territorios.map((t) => t.id) ?? [],
            inclinacion: 0,
            margen: aireZonas,
            sinCopia: true,
          }
      : nota?.foco && nota.donde
        ? {
            clave: `nota-${nota.donde.join()}`,
            foco: nota.donde,
            inclinacion: 0,
            margen: franja(60),
            sinCopia: true,
          }
        : mira
          ? null
          : enfoque3d;
  const zonasDeMision = viendoMision
    ? infoMision.partes
        .filter((p) => p.zona !== null && (mision.elegida === null || p.id === mision.elegida))
        .map((p) => ({
          id: p.id,
          // Elegida en pantalla baja, el nombre ya está en su botón y taparía los territorios.
          nombre: bajo && mision.elegida !== null ? "" : p.nombre,
          color: p.color,
          territorios: p.territorios,
        }))
    : [];
  const fuerza = (id: string, bando: "a" | "d") => ({
    ejercitos: base[id]?.ejercitos ?? 0,
    bajas: batalla && bajas.clave === batalla.clave ? bajas[bando] : 0,
    color: base[id]?.color ?? COLOR_NEUTRAL,
  });
  const enTransicion =
    presentacion !== null ||
    (cambio !== null && cambio.clave !== turnoVisto && !batalla && !fin && hayTransicion());
  // Misiles, fábricas y escudos se ven con el mapa despejado: tras el aviso de turno y los dados.
  const suceso = trasladando ? traslado : ultimaDinamica(registro, vista);
  const dinamica = suceso && {
    ...suceso,
    enEspera:
      relevo ||
      hayBatalla ||
      viendoZonas ||
      viendoMision ||
      (!trasladando && (enTransicion || mostrandoCalculo)),
  };
  const jugadorTransicion = (id: PlayerId): JugadorTransicion => {
    const j = publico.players[id];
    return {
      id,
      nombre: j?.name ?? id,
      color: j?.color ?? "red",
      eliminado: j?.eliminated ?? false,
    };
  };
  // Con varios humanos en el mismo dispositivo la carta se avisa en su propia pantalla.
  const premiado = remoto || humanos.length === 1 ? (cambio?.premiado ?? null) : null;
  const cartaGanada = premiado === visor && verPrivado ? (vista.mano.at(-1) ?? null) : null;

  // Etiquetas con el nombre de los territorios: el origen elegido y, a la derecha, el objetivo
  // (el que está bajo el cursor mientras se elige; el elegido después).
  const colorTerritorio = (id: string): PlayerColor | null => {
    // Mientras se animan los dados, el atacado conserva su dueño de antes.
    const dueno =
      batalla && id === batalla.resumen.destino ? batalla.defensor : publico.territories[id]?.owner;
    return (dueno && dueno !== "neutral" ? publico.players[dueno]?.color : undefined) ?? null;
  };
  // Tras conquistar el territorio ya es propio: ni etiquetas ni tarjeta del rival.
  const parVisible = paso.tipo === "conquista" && !batalla ? null : parAtaque;
  const etiquetaOrigen =
    parVisible?.origen ?? (paso.tipo === "ataque-destino" ? paso.origen : null);
  const etiquetaDestino =
    parVisible?.destino ??
    (paso.tipo === "ataque-destino" &&
    hover !== null &&
    destinosAtaque(vista, paso.origen).includes(hover.id)
      ? hover.id
      : null);

  // En ataque y movimiento las preguntas y botones van arriba, bajo la tarjeta de fase.
  // En colocación el menú (Deshacer, Sugerir…) también va arriba: abajo tapaba los controles de zoom.
  const accionesArriba = /^(ataque|mover)-/.test(paso.tipo) || enColocacion;

  const puedeMoverTropas = origenesMover(vista).length > 0;
  const modoAvance: "principal" | "off" | "mover" | "terminar" | undefined = enColocacion
    ? hayPrincipal
      ? "principal"
      : "off"
    : paso.tipo.startsWith("ataque-")
      ? puedeMoverTropas
        ? "mover"
        : "terminar"
      : paso.tipo.startsWith("mover-")
        ? "terminar"
        : undefined;
  function avanzar(modo: "principal" | "mover" | "terminar") {
    // Siempre activo (también a mitad de un ataque): cierra la batalla si estaba abierta.
    if (modo !== "principal") cerrarBatallas();
    if (modo === "principal") principal.current?.();
    else despachar({ tipo: modo === "mover" ? "elegirMoverTropas" : "terminarTurno" });
  }

  function sonarResultado() {
    if (!batalla) return;
    const r = batalla.resumen;
    const ataco = publico.currentPlayer === visor;
    const propias = ataco ? r.bajasAtacante : r.bajasDefensor;
    const ajenas = ataco ? r.bajasDefensor : r.bajasAtacante;
    if (r.conquistado) sonar(ataco ? "conquista" : "perdida");
    else if (propias !== ajenas) sonar(ajenas > propias ? "ganada" : "perdida");
  }

  // Ya se repartió todo: aparece un botón grande abajo para confirmar y continuar.
  // Neutrales por colocar (partidas de 2 jugadores): se reparten después de los propios.
  const neutralesFaltan = paso.tipo === "colocar-inicial" ? paso.neutrales : 0;
  const listoParaContinuar =
    enColocacion && paso.faltan === 0 && neutralesFaltan === 0 && hayPrincipal && !mostrandoCalculo;

  // Tarjeta de abajo: solo al colocar (con el territorio bajo el cursor) o en el turno de otro.
  const idTarjeta = ui.seleccion ?? hover?.id ?? null;
  const colocando =
    (paso.tipo === "colocar-inicial" || paso.tipo === "refuerzo" || paso.tipo === "inicio-turno") &&
    ((faltan ?? 0) > 0 || neutralesFaltan > 0 || mostrandoCalculo);
  // Al colocar, la tarjeta sale al elegir (tocar o pasar el cursor) un territorio; lo que queda
  // por poner va en la tarjeta del jugador.
  // Partidas de 2 (reglas §9): también se reparten ejércitos neutrales en los territorios grises.
  // Elegido uno de esos, la tarjeta va en gris y cuenta los neutrales, no los propios.
  const tarjetaNeutral =
    neutralesFaltan > 0 &&
    (faltan ?? 0) === 0 &&
    idTarjeta !== null &&
    objetivosNeutrales(vista).includes(idTarjeta);
  // Ya puso los suyos y quedan neutrales (con o sin territorio elegido): la tarjeta, en gris, dice que
  // toca un neutral y cuántos faltan; nunca una cuenta suelta en el color del jugador.
  const soloNeutrales =
    !tarjetaNeutral && (faltan ?? 0) === 0 && neutralesFaltan > 0 && !mostrandoCalculo;
  const tarjetaAbajo: {
    color: PlayerColor | null;
    texto: string;
    disponibles: number | null;
  } | null = colocando
    ? {
        color: tarjetaNeutral || soloNeutrales ? null : (activo?.color ?? null),
        texto: soloNeutrales
          ? "Neutrales: toca uno gris"
          : idTarjeta !== null
            ? tarjetaNeutral
              ? `${nombres.territorio(idTarjeta)} · neutral`
              : nombres.territorio(idTarjeta)
            : (faltan ?? 0) > 0
              ? "Coloca tus ejércitos"
              : "Coloca los neutrales",
        disponibles: tarjetaNeutral
          ? neutralesFaltan
          : (faltan ?? 0) > 0 || mostrandoCalculo
            ? faltan
            : neutralesFaltan,
      }
    : // Con el cursor sobre cualquier territorio (y sin etiquetas de ataque): su nombre, del color
      // de su dueño.
      hover !== null && etiquetaOrigen === null && !batalla
      ? {
          color: colorTerritorio(hover.id),
          texto: [nombres.territorio(hover.id), textoDelLugar(vista, hover.id)]
            .filter(Boolean)
            .join(" · "),
          disponibles: null,
        }
      : eligiendo
        ? {
            color: activo?.color ?? null,
            texto:
              ui.seleccion !== null
                ? nombres.territorio(ui.seleccion)
                : paso.tipo === "reclamar"
                  ? "Elige un territorio libre"
                  : "Elige tu cuartel (es secreto)",
            disponibles: null,
          }
        : paso.tipo === "espera"
          ? {
              color: null,
              texto: esperaA ? `Turno de ${esperaA}` : "Turno del oponente",
              disponibles: null,
            }
          : null;

  // Rueda de refuerzos sobre el territorio elegido.
  const objetivosPropios = enColocacion ? objetivosColocar(vista) : [];
  const objetivosRueda = [
    ...objetivosPropios,
    ...(neutralesFaltan > 0 && (faltan ?? 0) === 0 ? objetivosNeutrales(vista) : []),
  ];
  const selValida = selRueda !== null && objetivosRueda.includes(selRueda);
  const idHover =
    !selValida && hover !== null && hover.circulo && objetivosRueda.includes(hover.id)
      ? hover.id
      : null;
  // Con un territorio elegido el selector se queda en él; sin ninguno, sigue al cursor.
  const idRueda = idHover ?? selRueda;
  const ruedaAqui = idRueda !== null && objetivosRueda.includes(idRueda);
  const esNeutralRueda = idRueda !== null && !objetivosPropios.includes(idRueda);
  const pendienteRueda =
    idRueda === null ? 0 : (ui.neutrales[idRueda] ?? 0) + (ui.pendientes[idRueda] ?? 0);
  const valorRueda = idRueda === null ? 0 : colocadoEn(vista, ui, idRueda);
  const restoRueda = !enColocacion ? 0 : esNeutralRueda ? neutralesFaltan : paso.faltan;
  // Tras conquistar pasan todos menos 1 al territorio ganado; se reparte con − / + sobre él.
  const conquista = paso.tipo === "conquista" ? publico.pendingConquestMove : null;
  const cantidadConquista = conquista ? (cantidadActual(paso, ui, vista) ?? conquista.max) : 0;
  // Mover tropas: el − / + / ✓ va sobre el destino (la cantidad que llega).
  const movimiento = paso.tipo === "mover-cantidad" ? paso : null;
  const limMover = movimiento ? limitesCantidad(movimiento, vista) : null;
  const cantidadMover = movimiento ? (cantidadActual(movimiento, ui, vista) ?? 0) : 0;
  // Durante la animación de los dados no hay selector: la conquista empieza cuando terminan.
  const superposicion =
    batalla || viendoZonas || viendoMision
      ? null
      : mira
        ? previsto !== null && mira.nombre !== "puerto"
          ? {
              territorio: previsto,
              contenido: (
                <Apuntado
                  nombre={mira.nombre}
                  resultado={
                    mira.nombre === "misil"
                      ? `${publico.territories[previsto]?.armies ?? 0} → ${trasElMisil(publico.territories[previsto]?.armies ?? 0)}`
                      : "Nadie podrá atacarlo"
                  }
                  elegido={elegido !== null}
                  onSi={() => usarPoder(mira.nombre, previsto)}
                  onNo={() => apuntar(null)}
                />
              ),
            }
          : null
        : eligiendo && ui.seleccion !== null
          ? {
              territorio: ui.seleccion,
              contenido: (
                <ConfirmarPais
                  key={ui.seleccion}
                  titulo={
                    paso.tipo === "reclamar" ? "Elegir este territorio" : "Elegir este cuartel"
                  }
                  onConfirmar={() => despachar({ tipo: "confirmar" })}
                />
              ),
            }
          : movimiento && limMover
            ? {
                territorio: movimiento.destino,
                contenido: (
                  <RuedaPais
                    color={activo ? infoColor(activo.color).css : "#4aa3e8"}
                    total={(publico.territories[movimiento.destino]?.armies ?? 0) + cantidadMover}
                    todoAqui={false}
                    puedeSubir={cantidadMover < limMover.max}
                    puedeBajar={cantidadMover > limMover.min}
                    onSubir={() => despachar({ tipo: "elegirCantidad", n: cantidadMover + 1 })}
                    onBajar={() => despachar({ tipo: "elegirCantidad", n: cantidadMover - 1 })}
                    onTodos={() => despachar({ tipo: "elegirCantidad", n: limMover.max })}
                    onConfirmar={() => despachar({ tipo: "confirmarMover" })}
                    onCancelar={cancelarMover}
                  />
                ),
              }
            : conquista
              ? {
                  territorio: conquista.to,
                  contenido: (
                    <RuedaPais
                      color={activo ? infoColor(activo.color).css : "#4aa3e8"}
                      total={(publico.territories[conquista.to]?.armies ?? 0) + cantidadConquista}
                      todoAqui={false}
                      puedeSubir={cantidadConquista < conquista.max}
                      puedeBajar={cantidadConquista > conquista.min}
                      onSubir={() =>
                        despachar({ tipo: "elegirCantidad", n: cantidadConquista + 1 })
                      }
                      onBajar={() =>
                        despachar({ tipo: "elegirCantidad", n: cantidadConquista - 1 })
                      }
                      onTodos={() => despachar({ tipo: "elegirCantidad", n: conquista.max })}
                      onConfirmar={() => despachar({ tipo: "confirmarMover" })}
                    />
                  ),
                }
              : ruedaAqui && idRueda !== null && !mostrandoCalculo && enColocacion
                ? {
                    territorio: idRueda,
                    contenido: (
                      <RuedaPais
                        color={
                          esNeutralRueda
                            ? "#8e98a3"
                            : activo
                              ? infoColor(activo.color).css
                              : "#4aa3e8"
                        }
                        total={(publico.territories[idRueda]?.armies ?? 0) + pendienteRueda}
                        todoAqui={
                          restoRueda === 0 && valorRueda > 0 && estado[idRueda]?.todoAqui === true
                        }
                        puedeSubir={restoRueda > 0}
                        puedeBajar={valorRueda > 0}
                        onSubir={() => despachar({ tipo: "sumar", id: idRueda })}
                        onBajar={() => despachar({ tipo: "restar", id: idRueda })}
                        onTodos={() => despachar({ tipo: "todosAqui", id: idRueda })}
                      />
                    ),
                  }
                : null;

  // Sobre tus arsenales y fortalezas listos: un atajo para apuntar.
  const flotantes: Flotante[] =
    mira || hayBatalla || viendoZonas || viendoMision || mostrandoCalculo || enTransicion
      ? []
      : poderes
          .filter((p) => p.estado === "listo" && (p.nombre === "misil" || p.nombre === "escudo"))
          .flatMap((p) => p.listos.map((territorio) => ({ territorio, nombre: p.nombre })))
          .filter((f) => f.territorio !== superposicion?.territorio)
          .map(({ territorio, nombre }) => {
            const titulo = nombre === "misil" ? "Lanzar misil" : "Poner escudo";
            return {
              territorio,
              contenido: (
                <button
                  type="button"
                  className="poder poder-flotante"
                  data-estado="listo"
                  aria-label={titulo}
                  title={titulo}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => pulsarPoder(nombre, territorio)}
                >
                  <IconoHud nombre={nombre} />
                </button>
              ),
            };
          });

  return (
    <main
      className={`pantalla partida${viendoZonas || viendoMision ? " viendo-zonas" : ""}${presentacion ? " presentando" : ""}`}
    >
      <h1 className="solo-lector">Partida</h1>
      <GirarTelefono />
      {ataqueAuto && (
        <button type="button" className="boton-detener" onClick={detenerAuto}>
          <span aria-hidden="true">■</span> Detener
        </button>
      )}
      <div className="hud-superior">
        {activo && (
          <TarjetaJugador
            jugador={{ nombre: activo.name, color: activo.color }}
            turno={textoTurno}
            cartas={activo.cardCount}
            detalle={
              colocando && !mostrandoCalculo && ((faltan ?? 0) > 0 || neutralesFaltan > 0)
                ? `${textoTurno} · ${(faltan ?? 0) > 0 ? `${faltan} por colocar${neutralesFaltan > 0 ? ` · ${neutralesFaltan} neutrales` : ""}` : `${neutralesFaltan} neutrales por colocar`}`
                : undefined
            }
            alTocar={espectador ? undefined : () => setPanel(panel === "cartas" ? null : "cartas")}
          />
        )}
        {activo && (
          <BarraFase
            etapa={etapaDePaso(paso, publico.phase)}
            estado={lineaEstado(paso, vista, esperaA)}
            listo={listoParaContinuar}
            fuerzas={
              luchando && parAtaque ? (
                <FuerzasCombate
                  atacante={fuerza(parAtaque.origen, "a")}
                  defensor={fuerza(parAtaque.destino, "d")}
                />
              ) : null
            }
            {...(modoAvance !== undefined
              ? { alAvanzar: modoAvance === "off" ? null : () => avanzar(modoAvance) }
              : {})}
          />
        )}
      </div>
      {remoto && <VotacionAusente publico={publico} visor={visor} sesion={sesion} />}
      {noticia !== null && Object.keys(publico.absences ?? {}).length === 0 && (
        <p className="noticia-partida" role="status">
          {noticia}
        </p>
      )}
      {cartelEliminado && (
        <CartelEliminado
          key={cartelEliminado.player}
          nombre={nombreDe(cartelEliminado.player)}
          color={publico.players[cartelEliminado.player]?.color ?? "red"}
          por={nombreDe(cartelEliminado.by)}
          cartas={cartelEliminado.cardsTransferred}
          esMio={remoto && cartelEliminado.player === visor}
          alTerminar={() => eliminaciones.anunciada(cartelEliminado)}
        />
      )}
      {eliminaciones.caido && !fin && (
        <VentanaEliminado
          por={nombreDe(eliminaciones.caido.by)}
          alSeguir={eliminaciones.cerrar}
          alSalir={irAInicio}
        />
      )}
      {avisoPreparacion &&
        !enTransicion &&
        !cartelEliminado &&
        // Con la carta delante, el turno ajeno no se anuncia encima (la desmontaría una y otra vez).
        !(cartaPendiente && avisoAjenoAlElegir) && (
          <TransicionTurno
            key={avisoPreparacion.clave}
            jugadores={publico.turnOrder.map(jugadorTransicion)}
            siguiente={avisoPreparacion.jugador}
            turno={publico.turn}
            esMio={avisoPreparacion.jugador === visor && !espectador}
            premio={null}
            {...(rotuloPreparacion ? { rotulo: rotuloPreparacion } : {})}
            alTerminar={() => setAvisoVisto(claveAviso)}
          />
        )}
      {presentacion && (
        <PresentacionInicio
          presentacion={presentacion}
          publico={publico}
          estado={base}
          yo={!espectador && (remoto || humanos.length === 1) ? visor : null}
          alSaltar={saltarPresentacion}
        />
      )}
      {enTransicion && !presentacion && !trasladando && cambio && !cartelEliminado && (
        <TransicionTurno
          key={cambio.clave}
          jugadores={publico.turnOrder.map(jugadorTransicion)}
          siguiente={cambio.jugador}
          turno={cambio.turno}
          esMio={cambio.jugador === visor && !espectador}
          premio={
            premiado
              ? {
                  jugador: jugadorTransicion(premiado),
                  esMio: premiado === visor,
                  carta: cartaGanada,
                  nombreTerritorio: cartaGanada?.territory
                    ? nombres.territorio(cartaGanada.territory)
                    : null,
                  silueta: cartaGanada?.territory ? siluetas.get(cartaGanada.territory) : undefined,
                  colorPropio:
                    cartaGanada?.territory &&
                    publico.territories[cartaGanada.territory]?.owner === visor
                      ? infoColor(publico.players[visor]?.color ?? "red").css
                      : null,
                }
              : null
          }
          alTerminar={() => setTurnoVisto(cambio.clave)}
        />
      )}
      {canje && canje.clave !== canjeVisto && !enTransicion && !hayBatalla && hayTransicion() && (
        <CanjeCartas
          key={canje.clave}
          canje={canje}
          nombre={nombreDe(canje.jugador)}
          color={infoColor(publico.players[canje.jugador]?.color ?? "red").css}
          esMio={canje.jugador === visor && !espectador}
          alTerminar={() => setCanjeVisto(canje.clave)}
        />
      )}
      {ajustes && (
        <PanelAjustes alCerrar={() => setAjustes(false)} alSalir={irAInicio}>
          {ajustesDePartida}
        </PanelAjustes>
      )}
      {etiquetaOrigen !== null && mira === null && (
        <div className="etiquetas-ataque" aria-hidden="true">
          {/* La misma tarjeta que la de abajo al colocar (TarjetaInferior), en fila. */}
          <TarjetaInferior
            enFila
            color={colorTerritorio(etiquetaOrigen)}
            texto={nombres.territorio(etiquetaOrigen)}
            disponibles={null}
          />
          {etiquetaDestino !== null && (
            <>
              <span className="etiqueta-flecha" />
              <TarjetaInferior
                key={etiquetaDestino}
                enFila
                color={colorTerritorio(etiquetaDestino)}
                texto={nombres.territorio(etiquetaDestino)}
                disponibles={null}
              />
            </>
          )}
        </div>
      )}
      {/* Le toca decidir al defensor: la pantalla se oscurece y se dice a quién se espera. */}
      {publico.pendingDefense !== null && paso.tipo !== "defensa" && (
        <div className="espera-defensor" role="status">
          <p>
            Esperando la decisión de <strong>{esperaA ?? "el defensor"}</strong>
            <br />
            <span>¿Defenderá con 1 o con 2 dados?</span>
          </p>
        </div>
      )}
      {parVisible && (
        <div className="hud-rival">
          <TarjetaJugador
            lado="derecha"
            jugador={
              rival
                ? { nombre: rival.name, color: rival.color }
                : { nombre: "Neutral", color: "neutral" as PlayerColor }
            }
            turno=""
            cartas={0}
            detalle={`${nombres.territorio(parVisible.destino)} · ${(batalla ? batalla.estadoAntes[parVisible.destino]?.ejercitos : publico.territories[parVisible.destino]?.armies) ?? 0}`}
          />
        </div>
      )}
      <nav className="hud-botones" aria-label="Información de la partida">
        {(
          [
            ["jugadores", "Jugadores", "jugadores"],
            ["bonos", "Bonos por zona", "bonos"],
            ...(espectador ? [] : ([["cartas", "Mis cartas", "cartas"]] as const)),
            ...(hayMisiones && !espectador ? ([["mision", "Misión", "mision"]] as const) : []),
          ] as const
        ).map(([id, texto, icono]) => (
          <button
            key={id}
            type="button"
            className="hud-boton cuadrado"
            aria-label={texto}
            title={texto}
            aria-pressed={
              id === "bonos" ? viendoZonas : id === "mision" && viendoMision ? true : panel === id
            }
            onClick={() => {
              if (id === "bonos") {
                if (viendoZonas) setZonas(null);
                else verZona(null);
                return;
              }
              if (id === "mision" && infoMision && verPrivado) {
                if (viendoMision) setMision(null);
                else verMision();
                return;
              }
              setMision(null);
              setZonas(null);
              setPanel(panel === id ? null : id);
            }}
          >
            <IconoHud
              nombre={icono}
              activo={
                id === "bonos" ? viendoZonas : id === "mision" && viendoMision ? true : panel === id
              }
            />
          </button>
        ))}
        <button
          type="button"
          className="hud-boton cuadrado"
          aria-label="Nombres de territorios"
          title="Nombres de territorios"
          aria-pressed={verNombres}
          onClick={() => setVerNombres(!verNombres)}
        >
          <IconoHud nombre="mundo" activo={verNombres} />
        </button>
        {remota && (
          <button
            type="button"
            className="hud-boton cuadrado con-cuenta"
            aria-label={chat.sinLeer > 0 ? `Chat, ${chat.sinLeer} sin leer` : "Chat"}
            title="Chat"
            aria-pressed={panel === "chat"}
            onClick={() => {
              setMision(null);
              setPanel(panel === "chat" ? null : "chat");
            }}
          >
            <IconoHud nombre="chat" activo={panel === "chat"} />
            {chat.sinLeer > 0 && (
              <span className="sin-leer" aria-hidden="true">
                {chat.sinLeer}
              </span>
            )}
          </button>
        )}
        <BotonVelocidad />
        {remoto && <Plazo sesion={sesion} pausado={hayBatalla} />}
        {auto && !remoto && humano !== null && (
          <button type="button" className="hud-boton" onClick={() => pasarABot(humano)}>
            Auto (desarrollo)
          </button>
        )}
        <button
          type="button"
          className="hud-boton cuadrado"
          aria-label="Ajustes"
          title="Sonido, música y salir"
          aria-pressed={ajustes}
          onClick={() => setAjustes(true)}
        >
          <IconoHud nombre="ajustes" activo={ajustes} />
        </button>
      </nav>
      {chat.globo && (
        <p className="chat-globo" role="status">
          <strong>{chat.globo.nombre}:</strong> {chat.globo.texto}
        </p>
      )}
      {!espectador &&
        !mostrandoCalculo &&
        !enTransicion &&
        !hayBatalla &&
        ataqueAuto === null &&
        panel === null &&
        !ajustes &&
        !viendoZonas &&
        !viendoMision &&
        !mira &&
        !cartaPendiente &&
        avisoPreparacion === null &&
        cartelEliminado === null && (
          <Tutorial modo={modo} leccion={leccionDePaso(paso, ui, resalte)} />
        )}
      {viendoZonas && panel === null && (
        <BarraZonas
          zonas={listaZonas}
          elegida={zonas.elegida}
          vista={vista}
          alElegir={(id) => setZonas({ elegida: id })}
          alDetalles={() => {
            setZonas(null);
            setPanel("bonos");
          }}
          alCerrar={() => setZonas(null)}
        />
      )}
      {viendoMision && vista.mision && (
        <VistaMision
          texto={describirMision(vista.mision, vista, nombres)}
          info={infoMision}
          elegida={mision.elegida}
          cumplida={vista.progreso?.complete === true}
          alElegir={(id) => setMision({ elegida: id })}
          alCerrar={() => setMision(null)}
        />
      )}
      {cartaPendiente &&
        vista.mision &&
        panel === null &&
        mision === null &&
        !enTransicion &&
        !hayBatalla &&
        (avisoPreparacion === null || avisoAjenoAlElegir) &&
        cartelEliminado === null && (
          <RevelarMision
            key={`${visor}-${vista.mision.id}`}
            texto={describirMision(vista.mision, vista, nombres)}
            info={infoMision}
            siluetas={siluetas}
            alVer={verMision}
            alGuardar={guardarCarta}
          />
        )}
      {!espectador &&
        paso.tipo === "espera" &&
        (vista.publico.status === "SETUP_HQ" ||
          (vista.publico.status === "SETUP_PLACE" &&
            vista.publico.config.initialPlacement === "simultaneous")) && (
          <EsperaPreparacion
            jugadores={publico.turnOrder.map((id) => ({
              id,
              nombre: publico.players[id]?.name ?? id,
              color: publico.players[id]?.color ?? "red",
            }))}
            listos={publico.setupDone ?? []}
            accion={publico.status === "SETUP_HQ" ? "eligiendo capital" : "colocando"}
            yo={visor}
          />
        )}
      <div className="partida-cuerpo">
        {/* Cartas, jugadores y misión: ventana grande al centro; tocar fuera la cierra (ADR-0029). */}
        {panel !== null && (
          <div
            className={`velo-panel${panel === "jugadores" || panel === "bonos" ? " sin-tinte" : ""}`}
            aria-hidden="true"
            onClick={() => setPanel(null)}
          />
        )}
        <aside
          className={`partida-lateral${panel !== null ? " abierto" : ""}${panel === "jugadores" || panel === "bonos" ? " ventana-jugadores" : ""}`}
        >
          {panel !== null && (
            <button type="button" className="boton cerrar-lateral" onClick={() => setPanel(null)}>
              Cerrar
              <kbd className="pista" aria-hidden="true">
                Esc
              </kbd>
            </button>
          )}
          {tipoPanel === "chat" && remota && <Chat sesion={remota} jugadores={publico.players} />}
          {tipoPanel === "jugadores" && <PanelJugadores vista={vista} actual={actorAhora} />}
          {tipoPanel === "bonos" && <PanelBonos vista={vista} />}
          {tipoPanel === "cartas" &&
            (verPrivado ? (
              <PanelCartas vista={vista} nombres={nombres} />
            ) : (
              <p className="detalle">Tus cartas se muestran cuando te toca jugar.</p>
            ))}
          {tipoPanel === "mision" &&
            (verPrivado ? (
              <PanelMision vista={vista} nombres={nombres} />
            ) : (
              <p className="detalle">Tu misión se muestra cuando te toca jugar.</p>
            ))}
        </aside>
        <div className="partida-centro">
          <div className="partida-mapa">
            <MapView
              mapaId={partida.mapa}
              estado={estadoVisible}
              onToque={alToque}
              onZona={verZona}
              alCargar={() => setMapaCargado(true)}
              camaraRef={camara}
              misTerritorios={misTerritorios}
              mostrarNombres={verNombres}
              llenar={ancha}
              margenMar={0.3}
              flotantes={flotantes}
              onHover={(id, circulo) => {
                setHover(id === null ? null : { id, circulo });
                // Al colocar, el − / + se muda al territorio bajo el cursor y se queda en él.
                if (
                  id !== null &&
                  id !== selRueda &&
                  !batalla &&
                  !mira &&
                  !viendoZonas &&
                  !viendoMision &&
                  objetivosRueda.includes(id)
                )
                  despachar({ tipo: "tocarTerritorio", id });
              }}
              superposicion={superposicion}
              enfoque3d={enfoque}
              flechas={
                mira
                  ? salida !== null && previsto !== null
                    ? [
                        {
                          desde: salida,
                          hasta: previsto,
                          tipo: "apunta" as const,
                          porMar: vaPorMar(vista, salida, previsto),
                        },
                      ]
                    : []
                  : viendoZonas || viendoMision
                    ? []
                    : flechas
              }
              zonasResaltadas={zonasDeMision}
              nombresDe={
                viendoMision
                  ? // En pantallas bajas los nombres se enciman: solo al elegir una parte.
                    bajo && mision.elegida === null
                    ? []
                    : focoMision(infoMision, mision.elegida)
                  : null
              }
              estallidos={deBot.estallidos}
              colocacion={deBot.colocacion}
              dinamica={dinamica}
              origenesAtaque={origenes}
              parpadeo={
                mostrandoCalculo && filaCalculo !== null
                  ? (filasCalculo[filaCalculo]?.territorios ?? [])
                  : (nota?.donde ?? [])
              }
              batalla={
                batalla
                  ? {
                      clave: batalla.clave,
                      origen: batalla.resumen.origen,
                      destino: batalla.resumen.destino,
                      contenido: (medir) => (
                        <BatallaDados
                          key={batalla.clave}
                          medir={medir}
                          dadosAtacante={batalla.resumen.dadosAtacante}
                          dadosDefensor={batalla.resumen.dadosDefensor}
                          colorAtacante={batalla.colorAtacante}
                          colorDefensor={batalla.colorDefensor}
                          alBaja={(bando) =>
                            setBajas((b) => {
                              const n = b.clave === batalla.clave ? b : { a: 0, d: 0 };
                              return {
                                clave: batalla.clave,
                                a: n.a + (bando === "a" ? 1 : 0),
                                d: n.d + (bando === "d" ? 1 : 0),
                              };
                            })
                          }
                          alTerminar={() => {
                            sonarResultado();
                            cerrarBatalla();
                            seguirAuto();
                          }}
                        />
                      ),
                    }
                  : null
              }
            />
            {batalla && parAtaque && (
              <FranjaCombate
                atacante={fuerza(parAtaque.origen, "a")}
                defensor={fuerza(parAtaque.destino, "d")}
              />
            )}
            {activo &&
              tarjetaAbajo &&
              !viendoZonas &&
              !viendoMision &&
              !enTransicion &&
              (etiquetaOrigen === null || mira !== null) && (
                <TarjetaInferior
                  color={mira ? activo.color : tarjetaAbajo.color}
                  texto={mira ? AL_APUNTAR[mira.nombre] : tarjetaAbajo.texto}
                  disponibles={mira ? null : tarjetaAbajo.disponibles}
                  retener={mostrandoCalculo}
                />
              )}
            {!hayBatalla &&
              !viendoZonas &&
              !viendoMision &&
              !mostrandoCalculo &&
              !enTransicion &&
              !cartaPendiente &&
              panel === null && (
                <BarraPoderes
                  poderes={poderes}
                  apuntando={mira?.nombre ?? null}
                  nota={nota?.texto ?? null}
                  alPulsar={pulsarPoder}
                />
              )}
            {/* Con dados a la vista espera: aún se está viendo la última pelea del turno anterior. */}
            {mostrandoCalculo &&
              activo &&
              !enTransicion &&
              !hayBatalla &&
              !cartaPendiente &&
              !viendoMision && (
                <CalculoEjercitos
                  key={claveCalculo}
                  titulo={
                    paso.tipo === "inicio-turno" ? "Refuerzos del turno" : "Ejércitos iniciales"
                  }
                  filas={filasCalculo}
                  total={totalCalculo}
                  color={activo.color}
                  alFila={setFilaCalculo}
                  alTerminar={() => {
                    if (claveCalculo !== null) setCalculoHecho((h) => new Set(h).add(claveCalculo));
                    // Tras explicar de dónde salen los refuerzos se pasa directo a colocarlos.
                    if (paso.tipo === "inicio-turno") despachar({ tipo: "empezarTurno" });
                  }}
                />
              )}
          </div>
          <div className="partida-pie">
            <div
              className={`partida-inferior${menuEscondido ? " menu-oculto" : ""}${accionesArriba ? " acciones-arriba" : ""}${batalla ? " batalla-activa" : ""}${paso.tipo === "defensa" ? " defensa-frente" : ""}`}
            >
              {falloBots && (
                <div className="aviso error" role="alert">
                  <p>Los bots dejaron de jugar por un error. La partida está guardada.</p>
                  <button type="button" className="boton" onClick={irAInicio}>
                    Volver al inicio
                  </button>
                </div>
              )}
              {avisoRecarga && hayColocacion && pasoAlCargar !== "inicio-turno" && (
                <div className="aviso" role="status">
                  <p>Las colocaciones sin confirmar se descartaron.</p>
                  <button type="button" className="boton" onClick={() => setAvisoRecarga(false)}>
                    Cerrar
                  </button>
                </div>
              )}
              {aviso && (
                <p className="aviso error" role="alert">
                  {aviso}
                </p>
              )}
              {espectador || yoEliminado ? (
                <section aria-label="Estado de la partida">
                  <h2 className="panel-titulo">
                    {espectador ? "Mirando como espectador" : "Has sido eliminado: sigues mirando"}
                  </h2>
                  <p>{esperaA ? `Está jugando ${esperaA}.` : "Esperando a los jugadores."}</p>
                </section>
              ) : (
                <PanelAcciones
                  paso={paso}
                  vista={vista}
                  ui={ui}
                  nombres={nombres}
                  despachar={despachar}
                  registrarPrincipal={(f) => {
                    principal.current = f;
                    setHayPrincipal(f !== null);
                  }}
                  extras={extras}
                />
              )}
              <Registro
                eventos={registro}
                vista={vista}
                nombres={nombres}
                {...(remoto ? { yo: visor } : {})}
              />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
