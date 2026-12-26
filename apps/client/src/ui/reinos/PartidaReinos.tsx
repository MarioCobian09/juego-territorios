// Pantalla del modo Reinos (SPEC-REG-004): un tablero de pergamino donde todo se juega tocando el mapa, las
// cartas y las monedas. El estado llega de golpe; `ColaSucesos` lo enseña jugada a jugada.
import { conColor } from "../colores";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type {
  CartaReino,
  EstadoReinos,
  JugadaReinos,
  PlayerId,
  SucesoReinos,
  TerritoryId,
} from "@territorios/shared";
import { autoActivo } from "../../ayudaAuto";
import { sonar } from "../../audio/efectos";
import { useApp, type DatosPartida } from "../../estado/app";
import { dur } from "../../estado/velocidad";
import { humanoQueDecide } from "../../flujo/relevo";
import { hayWebGL } from "../../mapa/base3d";
import { puedeAnimar } from "../../mapa/efectos";
import { MapView, type CamaraControl } from "../../mapa/MapView";
import { ciudadDe, consejoReinos, coronasDe, ejercitoDe } from "../../sesion/comun/reinos";
import type { OpcionesJugarBots } from "../../sesion/local/SesionLocal";
import type { Sesion } from "../../sesion/tipos";
import { instalarAtajos, type ManejadoresAtajos } from "../atajos";
import { Chat, useChatNuevo } from "../Chat";
import { comoRemota } from "../usarSesion";
import { BotonVelocidad } from "../partida/BotonVelocidad";
import { GirarTelefono } from "../partida/GirarTelefono";
import { PanelAjustes } from "../partida/PanelAjustes";
import { SeccionPartida } from "../partida/SeccionPartida";
import { Plazo } from "../partida/Plazo";
import { NOTICIA_MS, useAvisosConexion } from "../partida/useAvisosConexion";
import { VotacionAusente } from "../partida/VotacionAusente";
import { alCambiarTutorial, aprender, memoriaTutorial } from "../tutorial/memoria";
import { Tutorial } from "../tutorial/Tutorial";
import { Batalla } from "./Batalla";
import { Mano, Naipe } from "./Cartas";
import { Casas, type Casa } from "./Casas";
import { ColaSucesos } from "./cola";
import { ARBOLEDA } from "./arboleda";
import { useDecorado } from "./decorado";
import {
  Coronacion,
  EscenaCaida,
  EscenaCarta,
  EscenaPujas,
  EscenaRonda,
  PergaminoCerrado,
  romano,
  Vuelos,
} from "./Escenas";
import { finDeBatalla } from "./cronica";
import { FichaCiudad } from "./FichaCiudad";
import { jugadaDe, modoDe, planDe, planVacio, tocables, tocar, type Plan } from "./flujo";
import { Glifo } from "./Glifo";
import { DIBUJO_CARTA, type NombreGlifo } from "./glifos";
import { contar, guiaReinos } from "./guia";
import { Letrero, type Hecho } from "./Letrero";
import { CONSEJO_CARTAS, motivo } from "./saber";
import { leccionReinos, leccionSuceso, previasReinos } from "./lecciones";
import { Libro } from "./Libro";
import { Presentacion } from "./Presentacion";
import { colorDeEjercito, marcasReinos } from "./marcas";
import { Mercado } from "./Mercado";
import { flechasDe, gestaDe, llegadaDe, sinLosQueMarchan } from "./movimientos";
import { Puja } from "./Puja";
import { sobreElMapa } from "./SobreElMapa";
import { useRetratos } from "./useRetratos";
import { useSonidosReinos } from "./useSonidosReinos";
import { useAmbiente } from "../useAmbiente";
import "../partida/partida.css";
import "./reinos.css";
import "./escenas.css";

type SesionConBots = Sesion & { jugarBots?: (o?: OpcionesJugarBots) => Promise<number> };
type Panel = "chat";

const ANTIGUO = { bosques: ARBOLEDA };
const pintarFila = (de: string) => <Glifo de={de as NombreGlifo} color="#8f3322" />;
const dibujoVelocidad = (doble: boolean) => (
  <span className="rn-ritmo">
    <Glifo de={doble ? "caballeria" : "bota"} color="#8f3322" />
    <b>{doble ? "×2" : "×1"}</b>
  </span>
);
/** En línea la partida no se detiene: una explicación tampoco puede quedarse para siempre. */
const PAUSA_EN_LINEA_MS = 20_000;
/** Lo que se guarda en «Qué pasó»: las jugadas, no los cambios de turno. */
const SE_APUNTA = new Set<SucesoReinos["tipo"]>([
  "CIUDAD",
  "EXPANSION",
  "MANIOBRA",
  "TRIBUTO",
  "COMPRA",
  "FORTIFICA",
  "ASALTO",
  "REY",
  "BATALLA",
  "ELIMINADO",
]);
const HECHOS_MAX = 24;
/** Lo que ya cuenta la presentación: no se repite en globos. */
const PRESENTADO = ["reinos-presentacion", "reinos-objetivo", "reinos-ronda"];
const SIN_PAUSA: OpcionesJugarBots = { sinPausa: true };
/** Pasar con la carta sin usar pide un segundo toque antes de estos ms. */
const ARMADO_MS = 2500;
const CORONACION_MS = 4200;
const CALENTAR_MS = 5000;

/** En qué momento exacto de la partida vale un plan: al cambiar, lo elegido se olvida. */
const claveDe = (e: EstadoReinos, p: PlayerId): string => {
  const t = e.turno;
  return [
    p,
    e.fase,
    e.subasta,
    e.ronda,
    e.paso,
    e.indice,
    t?.orden,
    t?.extra,
    t?.maniobraGratis,
  ].join("|");
};

export function PartidaReinos({
  sesion,
  partida,
  opcionesBots: opcionesProp,
}: {
  sesion: Sesion;
  partida: DatosPartida;
  opcionesBots?: OpcionesJugarBots | undefined;
}) {
  const irAResultados = useApp((s) => s.irAResultados);
  const irAInicio = useApp((s) => s.irAInicio);
  const pasarABot = useApp((s) => s.pasarABot);
  const auto = useMemo(() => autoActivo(), []);
  const opcionesBots = opcionesProp ?? (auto ? SIN_PAUSA : undefined);
  const cola = useMemo(
    () => new ColaSucesos(sesion, opcionesBots?.sinPausa === true),
    [sesion, opcionesBots],
  );
  const foto = useSyncExternalStore(cola.suscribir, cola.foto);
  const { suceso, ocupada } = foto;

  const remoto = partida.local !== undefined;
  const espectador = remoto && partida.local === "";
  const jugadores = partida.jugadores;
  const humanos = jugadores.filter((j) => !j.bot);
  const decide = sesion.quienDecide();
  /** El pergamino que ya se abrió (varias personas en un mismo aparato). */
  const [abierto, setAbierto] = useState<string | null>(null);
  const humano = remoto ? partida.local || null : humanoQueDecide(decide, jugadores, null);
  const visor: PlayerId = partida.local ?? humano ?? humanos[0]?.id ?? jugadores[0]?.id ?? "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const vista = useMemo(() => sesion.vista(visor), [sesion, visor, foto.version]);
  const real = vista.reinos as EstadoReinos;
  const tablero = foto.tablero ?? real;
  const publico = vista.publico;
  const fin = publico.status === "GAME_OVER";
  const ultimo = fin ? sesion.eventos().find((x) => x.type === "GAME_OVER") : undefined;
  const idGanador = ultimo?.type === "GAME_OVER" ? ultimo.winner : null;

  const colorDe = (id: PlayerId) => publico.players[id]?.color ?? "red";
  const cssDe = (id: PlayerId | null) => colorDeEjercito(id, colorDe);
  const sueltos = Object.keys(real.jugadores).filter((id) => publico.players[id] === undefined);
  const casas: Casa[] = [
    ...publico.turnOrder.map((id) => ({
      id,
      nombre: publico.players[id]?.name ?? id,
      css: cssDe(id),
      suelto: false,
      caida: !ocupada && publico.players[id]?.eliminated === true,
    })),
    ...sueltos.map((id) => ({
      id,
      nombre: "Mercenarios",
      css: cssDe(id),
      suelto: true,
      caida: !ocupada && !real.mercenarios.includes(id),
    })),
  ];
  const casaDe = (id: PlayerId | null) => casas.find((c) => c.id === id);

  // --- Mi turno y lo que llevo elegido ---
  const meToca = !fin && !ocupada && !espectador && humano !== null && decide.includes(humano);
  const secreto = real.fase === "puja" || real.fase === "cartas" || real.fase === "mando";
  /** Con qué ejército juego: el mío o los mercenarios, si esta ronda los mando yo. */
  const ejercito = meToca ? ejercitoDe(real, visor) : visor;
  const claveSecreta = `${real.fase}|${real.ronda}|${humano}`;
  const cerrado = meToca && secreto && !remoto && humanos.length > 1 && abierto !== claveSecreta;
  const clave = claveDe(real, ejercito);
  const [guardado, setGuardado] = useState<{ clave: string; plan: Plan }>({
    clave: "",
    plan: planVacio(),
  });
  const plan = guardado.clave === clave ? guardado.plan : planVacio();
  const planear = (p: Plan) => setGuardado({ clave, plan: p });
  const modo = meToca ? modoDe(real, plan) : "nada";
  const aTocar = meToca && !secreto ? tocables(real, ejercito, plan) : null;
  const jugada = meToca && !secreto ? jugadaDe(real, ejercito, plan) : null;

  const [mirada, setMirada] = useState<TerritoryId | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [ajustes, setAjustes] = useState(false);
  const [libro, setLibro] = useState(false);
  const memoria = useSyncExternalStore(alCambiarTutorial, memoriaTutorial, memoriaTutorial);
  const [armado, setArmado] = useState(false);
  /** La carta en juego, explicada: se cierra sola al pasar a otra cosa. */
  const [viendoCarta, setViendoCarta] = useState<string | null>(null);
  const [falloBots, setFalloBots] = useState(false);
  /** Quién se fue o volvió: se lee arriba unos segundos. */
  const [noticia, setNoticia] = useState<string | null>(null);
  useEffect(() => {
    if (noticia === null) return;
    const t = window.setTimeout(() => setNoticia(null), NOTICIA_MS);
    return () => window.clearTimeout(t);
  }, [noticia]);
  useAvisosConexion(publico, visor, setNoticia);
  const camara = useRef<CamaraControl>(null);

  /** La lección que se está viendo. */
  const leccion =
    meToca && !cerrado && panel === null && !ajustes && !libro
      ? leccionReinos(real, ejercito, plan, aTocar ?? { elegibles: [], destinos: [] })
      : null;

  function enviar(j: JugadaReinos): void {
    if (humano === null) return;
    const r = sesion.enviar(humano, { type: "REINOS", jugada: j });
    if (!r.ok) {
      sonar("perdida");
      planear(planVacio());
    } else if (!r.descartada) {
      setGuardado({ clave: "", plan: planVacio() });
      // Hacerlo es haberlo aprendido (si ya le había salido: antes van las lecciones de leer).
      if (
        leccion &&
        j.tipo !== "PASAR" &&
        previasReinos(real, leccion).every((l) => memoriaTutorial().aprendidas.includes(l.id))
      )
        aprender(leccion.id);
    }
    setMirada(null);
    setArmado(false);
  }

  useEffect(() => {
    const s = sesion as SesionConBots;
    s.jugarBots?.(opcionesBots).catch((x: unknown) => {
      console.error("Reinos: fallo al mover a los bots", x);
      setFalloBots(true);
    });
  }, [sesion, foto.version, opcionesBots]);
  useEffect(() => {
    if (useApp.getState().restaurada) useApp.setState({ restaurada: false });
  }, []);
  // La primera batalla no espera a que la gráfica prepare su 3D.
  useEffect(() => {
    if (opcionesBots?.sinPausa || !hayWebGL() || !puedeAnimar()) return;
    let vigente = true;
    let campo: { calentar(): void; soltar(): void } | null = null;
    const t = window.setTimeout(
      () =>
        void import("./campo3d")
          .then((m) => {
            if (!vigente) return;
            campo = m;
            m.calentar();
          })
          .catch(() => undefined),
      CALENTAR_MS,
    );
    return () => {
      vigente = false;
      window.clearTimeout(t);
      campo?.soltar();
    };
  }, [opcionesBots]);
  useEffect(() => {
    if (!armado) return;
    const t = window.setTimeout(() => setArmado(false), ARMADO_MS);
    return () => window.clearTimeout(t);
  }, [armado]);
  // La corona baja sobre quien gana y luego salen los resultados.
  const coronando = fin && !ocupada;
  useEffect(() => {
    if (!coronando) return;
    sonar(idGanador === visor || !remoto ? "victoria" : "derrota");
    const t = window.setTimeout(irAResultados, opcionesBots?.sinPausa ? 0 : dur(CORONACION_MS));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coronando]);
  useAmbiente(
    Object.fromEntries(
      publico.turnOrder
        .filter((id) => !publico.players[id]?.eliminated)
        .map((id) => [id, coronasDe(tablero, id)]),
    ),
    decide[0] ?? visor,
    // Solo en las órdenes hay un turno: en pujas y cartas deciden varios a la vez.
    fin || tablero.ronda < 2 || real.fase !== "ordenes",
    "antigua",
  );
  useSonidosReinos(foto, meToca && !secreto ? clave : null);

  // --- El mapa ---
  const brillan: TerritoryId[] =
    suceso?.tipo === "TRIBUTO"
      ? suceso.territorios
      : suceso?.tipo === "CIUDAD" || suceso?.tipo === "FORTIFICA"
        ? [suceso.territorio]
        : suceso?.tipo === "COMPRA"
          ? suceso.compras.map((c) => c.territorio)
          : [];
  const decorado = useDecorado();
  const retrato = useRetratos(casas.map((c) => c.css));
  const gesta = gestaDe(suceso, foto.clave, tablero, cssDe, retrato);
  const estado = marcasReinos({
    tablero: sinLosQueMarchan(tablero, suceso, foto.cambiado),
    colorDe,
    tocables: aTocar,
    plan,
    yo: ejercito,
    cobrando: modo === "oro" && plan.ficha === null && plan.compras.length === 0,
    brillan,
    retrato,
  });
  const toque = (t: TerritoryId | null) => {
    if (aTocar !== null && modo !== "nada") {
      const nuevo = tocar(real, ejercito, plan, t);
      if (nuevo.compras.length > 0 && nuevo.compras !== plan.compras) sonar("moneda", 1);
      else if (nuevo.sitio !== null || nuevo.desde !== null) sonar("toque");
      planear(nuevo);
      setArmado(false);
      setMirada(real.fase === "ciudades" ? nuevo.sitio : null);
      return;
    }
    setMirada(t !== null && t !== mirada && ciudadDe(t) ? t : null);
  };
  const confirmar = () => {
    if (jugada) enviar(jugada);
  };
  /** Lo último aconsejado: se lee en el letrero hasta que se cambie lo elegido. */
  const [consejo, setConsejo] = useState<{
    clave: string;
    plan: Plan | null;
    texto: string;
  } | null>(null);
  const aconsejar = () => {
    sonar("toque");
    if (real.fase === "cartas") {
      setConsejo({ clave, plan: null, texto: CONSEJO_CARTAS });
      return;
    }
    const j = consejoReinos(real, humano ?? visor);
    const propuesto = planDe(real, j);
    planear(propuesto);
    setMirada(j.tipo === "CIUDAD" ? j.territorio : null);
    setConsejo({
      clave,
      plan: propuesto,
      texto: `${motivo(j, real)} ${j.tipo === "PASAR" ? "" : "Si te gusta, confirma."}`,
    });
  };
  const aconsejado =
    consejo?.clave === clave && (consejo.plan === null || consejo.plan === plan)
      ? consejo.texto
      : null;
  const miColor = cssDe(ejercito);

  // --- Terminar la carta ---
  const pasar = () => {
    if (!meToca || real.fase !== "ordenes") {
      sonar("aviso");
      return;
    }
    if (jugada) return enviar(jugada);
    const queda = aTocar !== null && aTocar.elegibles.length > 0;
    if (queda && !armado) {
      sonar("aviso");
      setArmado(true);
      return;
    }
    sonar("sello");
    enviar({ tipo: "PASAR" });
  };
  const cancelar = () => {
    if (libro) setLibro(false);
    else if (ajustes) setAjustes(false);
    else if (panel !== null) setPanel(null);
    else if (suceso?.tipo === "BATALLA") cola.saltar();
    else {
      planear(planVacio());
      setMirada(null);
    }
  };
  const manejadores = useRef<ManejadoresAtajos>({});
  useEffect(() => {
    manejadores.current =
      fin || cerrado
        ? {}
        : {
            principal: pasar,
            cancelar,
            acercar: () => camara.current?.acercar(),
            alejar: () => camara.current?.alejar(),
            vistaGeneral: () => camara.current?.vistaGeneral(),
          };
  });
  useEffect(() => instalarAtajos(() => manejadores.current), []);

  // --- Lo demás de la partida en línea ---
  const remota = comoRemota(sesion);
  const chat = useChatNuevo(remota, panel === "chat");
  const esAnfitrion = remoto && publico.players[visor]?.isHost === true;

  const quienJuega: PlayerId | null =
    suceso !== null && "jugador" in suceso
      ? suceso.jugador
      : suceso === null && !secreto && !fin
        ? (real.orden[real.indice] ?? null)
        : null;
  const jugadas: Record<PlayerId, readonly CartaReino[]> = Object.fromEntries(
    Object.entries(tablero.jugadores).map(([id, j]) => [id, j.elegidas]),
  );
  // La carta en juego, siempre a la vista abajo a la izquierda.
  const turno = !ocupada && !fin && real.fase === "ordenes" ? real.turno : null;
  const dosPartes = turno !== null && meToca && turno.orden && turno.extra;
  // La primera vez que pasa algo nuevo, la escena se detiene y se explica.
  const aprendiendo = !memoria.sabeReinos && !espectador;
  const presenta =
    aprendiendo && real.ronda === 0 && !memoria.aprendidas.includes("reinos-presentacion");
  const nueva = aprendiendo && !presenta ? leccionSuceso(suceso) : null;
  const explica = nueva && !memoria.aprendidas.includes(nueva.id) ? nueva : null;
  const idExplica = explica?.id ?? null;
  useEffect(() => {
    if (idExplica === null) return;
    cola.pausar();
    const t = remoto ? window.setTimeout(() => aprender(idExplica), PAUSA_EN_LINEA_MS) : 0;
    return () => {
      window.clearTimeout(t);
      cola.reanudar();
    };
  }, [idExplica, cola, remoto]);
  const esperarResultado = () => {
    cola.pausar();
    const batalla = foto.clave;
    if (remoto)
      window.setTimeout(() => {
        if (cola.foto().clave === batalla) cola.saltar();
      }, PAUSA_EN_LINEA_MS / 2);
  };
  const misTierras = Object.keys(real.casillas).filter((t) => real.casillas[t]?.dueno === ejercito);
  const ganador = casaDe(idGanador);
  const deQuien =
    suceso?.tipo === "BATALLA"
      ? `${casaDe(suceso.atacante)?.nombre} contra ${casaDe(suceso.defensor)?.nombre}`
      : quienJuega === null
        ? null
        : quienJuega === visor && !espectador
          ? "Tu jugada"
          : (casaDe(quienJuega)?.nombre ?? null);
  const guia = guiaReinos({
    e: suceso === null ? real : tablero,
    suceso,
    yo: ejercito,
    meToca,
    plan,
    tocables: aTocar ?? { elegibles: [], destinos: [] },
    quien: deQuien,
  });

  // Lo que se va viendo queda apuntado: si algo pasó muy deprisa, se puede leer después.
  const [apuntes, setApuntes] = useState<{ clave: number; lista: readonly Hecho[] }>({
    clave: 0,
    lista: [],
  });
  const hechos = apuntes.lista;
  if (suceso !== null && apuntes.clave !== foto.clave && SE_APUNTA.has(suceso.tipo)) {
    const css = cssDe("jugador" in suceso ? suceso.jugador : null);
    const texto =
      suceso.tipo === "BATALLA"
        ? finDeBatalla(
            suceso,
            {
              atacante: { nombre: casaDe(suceso.atacante)?.nombre ?? "", yo: false },
              defensor: { nombre: casaDe(suceso.defensor)?.nombre ?? "", yo: false },
            },
            ciudadDe(suceso.territorio)?.nombre ?? null,
          )
        : contar(suceso);
    const quien =
      suceso.tipo === "BATALLA"
        ? "Batalla."
        : `${casaDe("jugador" in suceso ? suceso.jugador : null)?.nombre ?? ""}:`;
    const hecho: Hecho = { clave: foto.clave, quien, css, texto };
    setApuntes({ clave: foto.clave, lista: [hecho, ...hechos].slice(0, HECHOS_MAX) });
  }

  // Si lo que toca pulsar quedó fuera de la vista (se había acercado a otro sitio), se ve todo el mapa.
  const porTocar = aTocar === null ? "" : `${clave}|${plan.desde}|${plan.ficha}`;
  useEffect(() => {
    if (aTocar === null) return;
    const ids = plan.desde === null ? aTocar.elegibles : aTocar.destinos;
    if (ids.length === 0) return;
    const alguno = ids.some((id) => {
      const r = document.getElementById(id)?.getBoundingClientRect();
      if (!r) return true;
      const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
      return x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight;
    });
    if (!alguno) camara.current?.vistaGeneral();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [porTocar]);

  return (
    <main
      className="pantalla partida reinos"
      data-fase={real.fase}
      style={{ "--ritmo": dur(1000) / 1300 } as React.CSSProperties}
    >
      <h1 className="solo-lector">Partida: Reinos</h1>
      <GirarTelefono />
      <div className="partida-cuerpo">
        <div className="partida-centro">
          <div className="partida-mapa">
            <MapView
              mapaId={partida.mapa}
              estado={estado}
              onToque={toque}
              camaraRef={camara}
              misTerritorios={misTierras}
              margenMar={0.35}
              decorado={decorado}
              antiguo={ANTIGUO}
              superposicion={sobreElMapa({
                suceso,
                clave: foto.clave,
                e: real,
                yo: ejercito,
                plan,
                activo: aTocar !== null,
                color: miColor,
                listo: jugada !== null,
                planear,
                confirmar,
              })}
              flechas={aTocar ? flechasDe(real, ejercito, plan) : []}
              gesta={gesta}
              colocacion={llegadaDe(suceso, foto.clave)}
              estallidos={
                suceso?.tipo === "ASALTO" && suceso.bajas > 0 && foto.cambiado
                  ? { clave: foto.clave, ids: [suceso.a] }
                  : null
              }
            />
          </div>
        </div>
      </div>
      <div className="rn-papel" aria-hidden="true" />

      <Casas
        casas={casas}
        tablero={tablero}
        activa={quienJuega}
        mia={espectador ? "" : visor}
        jugadas={jugadas}
      />
      {!fin && !cerrado && (
        <Letrero
          guia={
            aconsejado !== null && guia.mia
              ? { ...guia, titulo: "Consejo", texto: aconsejado }
              : guia
          }
          alAconsejar={
            aprendiendo && meToca && real.fase !== "puja" && real.fase !== "mando"
              ? aconsejar
              : null
          }
          ronda={tablero.ronda > 0 ? `Ronda ${romano(tablero.ronda)}` : ""}
          hechos={hechos}
        />
      )}
      {remoto && <VotacionAusente publico={publico} visor={visor} sesion={sesion} />}
      {noticia !== null && !falloBots && Object.keys(publico.absences ?? {}).length === 0 && (
        <p className="noticia-partida" role="status">
          {noticia}
        </p>
      )}
      {falloBots && (
        <p className="noticia-partida" role="alert">
          Un bot se quedó parado. Sal al inicio y continúa la partida.
        </p>
      )}

      {/* La carta en juego y, si es mía y tiene dos partes, cuál hago primero. */}
      {turno && (
        <div className={`rn-enjuego${meToca ? " mia" : ""}`} style={conColor(cssDe(quienJuega))}>
          <button
            type="button"
            className="rn-ver-carta"
            aria-label={`Qué hace ${DIBUJO_CARTA[turno.carta].nombre}`}
            aria-expanded={viendoCarta === clave}
            onClick={() => setViendoCarta(viendoCarta === clave ? null : clave)}
          >
            <Naipe carta={turno.carta} />
          </button>
          {viendoCarta === clave && (
            <p className="rn-explica" role="status">
              {DIBUJO_CARTA[turno.carta].texto}
            </p>
          )}
          {dosPartes && (
            <button
              type="button"
              className="rn-otra-parte"
              aria-pressed={plan.extra}
              aria-label={plan.extra ? "Volver a mover tropa" : "Hacer antes la acción extra"}
              onClick={() => {
                sonar("toque");
                planear({ ...planVacio(), extra: !plan.extra });
              }}
            >
              <Glifo
                de={plan.extra ? "lacayo" : turno.carta === "asalto" ? "asedio" : "escudo"}
                color={miColor}
              />
              <span>
                {plan.extra
                  ? "Volver a marchar"
                  : turno.carta === "asalto"
                    ? "Disparar primero"
                    : "Reforzar primero"}
              </span>
            </button>
          )}
        </div>
      )}
      {mirada !== null && suceso === null && (
        <FichaCiudad
          territorio={mirada}
          tablero={tablero}
          dueno={
            tablero.casillas[mirada]?.dueno === visor
              ? "Es tuya"
              : (casaDe(tablero.casillas[mirada]?.dueno ?? null)?.nombre ?? null)
          }
        />
      )}

      {meToca && !cerrado && (real.fase === "puja" || real.fase === "mando") && (
        <Puja
          key={clave}
          mercenarios={real.fase === "mando" ? cssDe(real.subasta) : null}
          oro={real.jugadores[visor]?.oro ?? 0}
          alPujar={(oro) => enviar({ tipo: "PUJAR", oro })}
        />
      )}
      {meToca && !cerrado && real.fase === "cartas" && (
        <Mano
          key={clave}
          mano={real.jugadores[visor]?.mano ?? []}
          alElegir={(cartas) => enviar({ tipo: "CARTAS", cartas })}
        />
      )}
      {modo === "oro" && (
        <Mercado
          tablero={real}
          yo={ejercito}
          plan={plan}
          color={miColor}
          alCambiar={planear}
          alConfirmar={confirmar}
        />
      )}
      {!fin && real.fase === "ordenes" && !espectador && (
        <button
          type="button"
          className={`rn-pasar${meToca ? " lista" : ""}${armado ? " armado" : ""}${jugada ? " con-orden" : ""}`}
          aria-label={jugada ? "Confirmar la orden" : "Terminar mi carta"}
          title={jugada ? "Confirmar la orden" : "Terminar mi carta"}
          onClick={pasar}
        >
          <Glifo de="cuerno" className="rn-primero" />
        </button>
      )}
      {!meToca && !ocupada && !fin && (
        <span className="rn-espera" role="status" aria-label="Esperando a los demás" />
      )}

      {suceso?.tipo === "RONDA" && (
        <EscenaRonda key={foto.clave} ronda={suceso.ronda} primero={casaDe(suceso.primero)} />
      )}
      {(suceso?.tipo === "PUJAS" || suceso?.tipo === "MANDO") && (
        <EscenaPujas key={foto.clave} suceso={suceso} casas={casas} />
      )}
      {suceso?.tipo === "CARTA" && (
        <EscenaCarta key={foto.clave} carta={suceso.carta} color={cssDe(suceso.jugador)} />
      )}
      {suceso?.tipo === "ELIMINADO" && (
        <EscenaCaida key={foto.clave} casa={casaDe(suceso.jugador)} />
      )}
      {suceso?.tipo === "BATALLA" && (
        <Batalla
          key={foto.clave}
          suceso={suceso}
          colorAtacante={cssDe(suceso.atacante)}
          colorDefensor={cssDe(suceso.defensor)}
          nombreAtacante={casaDe(suceso.atacante)?.nombre ?? ""}
          nombreDefensor={casaDe(suceso.defensor)?.nombre ?? ""}
          lugar={ciudadDe(suceso.territorio)?.nombre ?? null}
          mio={
            espectador
              ? null
              : suceso.atacante === visor
                ? "atacante"
                : suceso.defensor === visor
                  ? "defensor"
                  : null
          }
          quieta={explica !== null}
          conCalma={aprendiendo}
          alAcabar={esperarResultado}
          alSaltar={cola.saltar}
        />
      )}
      <Vuelos suceso={suceso} clave={foto.clave} />

      {cerrado && humano !== null && casaDe(humano) && (
        <PergaminoCerrado
          key={claveSecreta}
          casa={casaDe(humano) as Casa}
          alAbrir={() => {
            sonar("carta");
            setAbierto(claveSecreta);
          }}
        />
      )}
      {coronando && ganador && <Coronacion casa={ganador} alSeguir={irAResultados} />}

      <nav className="hud-botones" aria-label="Ajustes de la partida">
        <button
          type="button"
          className="hud-boton cuadrado"
          aria-label="Ajustes"
          title="Sonido, música y salir"
          aria-pressed={ajustes}
          onClick={() => setAjustes(true)}
        >
          <Glifo de="engranaje" />
        </button>
        <button
          type="button"
          className="hud-boton cuadrado"
          aria-label="Cómo se juega"
          title="Cómo se juega"
          aria-pressed={libro}
          onClick={() => setLibro(true)}
        >
          <Glifo de="libro" />
        </button>
        <BotonVelocidad dibujo={dibujoVelocidad} />
        {remota && (
          <button
            type="button"
            className="hud-boton cuadrado con-cuenta"
            aria-label={chat.sinLeer > 0 ? `Chat, ${chat.sinLeer} sin leer` : "Chat"}
            title="Chat"
            aria-pressed={panel === "chat"}
            onClick={() => setPanel(panel === "chat" ? null : "chat")}
          >
            <Glifo de="pluma" />
            {chat.sinLeer > 0 && (
              <span className="sin-leer" aria-hidden="true">
                {chat.sinLeer}
              </span>
            )}
          </button>
        )}
        {auto && !remoto && humano !== null && (
          <button type="button" className="hud-boton" onClick={() => pasarABot(humano)}>
            Auto (desarrollo)
          </button>
        )}
        {remoto && <Plazo sesion={sesion} />}
      </nav>
      {chat.globo && (
        <p className="chat-globo" role="status">
          <strong>{chat.globo.nombre}:</strong> {chat.globo.texto}
        </p>
      )}
      {panel !== null && (
        <>
          <div className="velo-panel" aria-hidden="true" onClick={() => setPanel(null)} />
          <aside className="partida-lateral abierto">
            {panel === "chat" && remota && <Chat sesion={remota} jugadores={publico.players} />}
          </aside>
        </>
      )}
      {ajustes && (
        <PanelAjustes reinos alCerrar={() => setAjustes(false)} alSalir={irAInicio}>
          {esAnfitrion && !fin && (
            <SeccionPartida
              tiempo={{
                valor: publico.config.turnTimerSeconds,
                alCambiar: (seconds) => {
                  sesion.enviar(visor, { type: "SET_TURN_TIMER", seconds });
                },
              }}
              turno={{
                nombre: publico.players[quienJuega ?? decide[0] ?? visor]?.name ?? "—",
                deTodos: false,
                alTerminar: () => {
                  sesion.enviar(visor, { type: "SKIP_TURN" });
                  setAjustes(false);
                },
              }}
            />
          )}
        </PanelAjustes>
      )}
      {presenta && (
        <Presentacion
          objetivo={real.objetivo}
          alAcabar={() => PRESENTADO.forEach((id) => aprender(id))}
        />
      )}
      {libro && <Libro objetivo={real.objetivo} ahora={guia} alCerrar={() => setLibro(false)} />}
      {explica && !libro && !ajustes ? (
        <Tutorial
          key="suceso"
          modo={publico.config.mode}
          reinos
          leccion={explica}
          previas={[]}
          pintar={pintarFila}
        />
      ) : (
        leccion &&
        !presenta && (
          <Tutorial
            key="jugada"
            modo={publico.config.mode}
            reinos
            leccion={leccion}
            previas={previasReinos(real, leccion)}
            pintar={pintarFila}
          />
        )
      )}
    </main>
  );
}
