// MapView: dibuja el SVG del mapa, la cámara (zoom y arrastre) y las insignias. Solo recibe
// datos y avisa con `onToque`; no conoce reglas ni acciones (SPEC-ARQ-005 §6).
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { dur } from "../estado/velocidad";
import type { ReactNode, Ref } from "react";
import type { TerritoryId } from "@territorios/shared";
import {
  PASO_ZOOM,
  desplazar,
  esDobleToque,
  pellizcar,
  superaUmbral,
  meterEnZonaLibre,
  vistaGeneral,
  zoomPorFactor,
  type ParDePuntos,
  type Punto,
  type ToqueRegistrado,
} from "./camara";
import type { Arbolado } from "./arboles";
import { crearEscena, type Escena } from "./escena";
import type { Flecha } from "./flechas";
import { cargarRecursosMapa, type RecursosMapa } from "./recursos";
import type { CamaraControl, DinamicaMapa, EstadoMapa, GestaMapa, ZonaMapa } from "./tipos";
import type { Camara, MargenEncuadre, Postura } from "./camara";
import { controlarPostura, type ControlPostura } from "./postura";
import "./mapa.css";

export type { CamaraControl, EstadoMapa, EstadoTerritorio, ResaltadoMapa } from "./tipos";

/** Radio (px de pantalla) alrededor del círculo de ejércitos que cuenta como «sobre el círculo». */
const RADIO_CIRCULO = 17;
/** Con el dedo, un toque tiembla más que el ratón: hasta 14 px sigue siendo toque, no arrastre. */
const UMBRAL_TACTIL = 14;

/** Dónde quedan los dos territorios de una batalla (px de la vista) y el tamaño de la vista. */
export interface GeometriaBatalla {
  origen: Punto;
  destino: Punto;
  ancho: number;
  alto: number;
}

/** Algo pegado al círculo de un territorio. */
export interface Flotante {
  territorio: TerritoryId;
  contenido: ReactNode;
}

export interface MapViewProps {
  mapaId: string;
  estado: EstadoMapa;
  /** Toque (sin arrastre) sobre un territorio, o `null` sobre el fondo. */
  onToque: (territorio: TerritoryId | null) => void;
  /** Toque en la placa «+N» de una zona. Sin él, las placas no reciben toques. */
  onZona?: ((zona: string) => void) | undefined;
  camaraRef?: Ref<CamaraControl>;
  /** Territorios del jugador: el botón «Ir a mis territorios» los encuadra (sin ellos, vista general). */
  misTerritorios?: readonly TerritoryId[];
  /** Muestra los nombres de los territorios (apagado por defecto). */
  mostrarNombres?: boolean;
  /** El cursor pasa por un territorio (o sale de todos: `null`). Solo con ratón. */
  /** Llena la pantalla con el mapa (recortado) y deja «estirar» el borde con rebote. */
  llenar?: boolean;
  /** Mar extra alrededor del mapa (fracción de la vista) para moverlo con comodidad. */
  margenMar?: number;
  /** Contenido pegado al ancla de un territorio (p. ej. la rueda de refuerzos). */
  superposicion?: { territorio: TerritoryId; contenido: ReactNode } | null;
  /** Botones flotando sobre sus territorios (los misiles y escudos listos). */
  flotantes?: readonly Flotante[];
  /** Flechas de ataque sobre el mapa. */
  flechas?: readonly Flecha[];
  /** Explosiones en insignias: cada `clave` nueva hace estallar las de `ids`. */
  estallidos?: { clave: number; ids: readonly string[] } | null;
  /** «+n» flotante sobre una insignia: cada `clave` nueva lo muestra una vez. */
  colocacion?: { clave: number; id: string; n: number } | null;
  /** De qué territorio viene el último ataque a cada uno: la conquista se pinta desde ese lado. */
  origenesAtaque?: Readonly<Record<TerritoryId, TerritoryId>>;
  /** Ejércitos que viajan de un territorio a otro: cada `clave` nueva se ve una sola vez. */
  viaje?: { clave: number; desde: string; hasta: string; glifo: string } | null;
  /** Marcha, asedio u obra de Reinos (ADR-0047): cada `clave` nueva se ve una sola vez. */
  gesta?: GestaMapa | null;
  /** Bomba, misil o blindaje (ADR-0046): cada `clave` nueva se ve una sola vez. */
  dinamica?: DinamicaMapa | null;
  /** SVG que se dibuja sobre el mar, en coordenadas del mapa (modo Reinos). */
  decorado?: string;
  /** Mapa antiguo (modo Reinos): el terreno en tinta y con estos bosques. */
  antiguo?: { bosques: readonly Arbolado[] } | null;
  /** Territorios que parpadean en blanco (explicación de un cálculo). */
  parpadeo?: readonly TerritoryId[];
  /**
   * Vista inclinada en 3D hacia unos territorios (`foco`). Con `izquierda` y `derecha` el mapa
   * además gira para dejar el primero a la izquierda y el segundo a la derecha.
   */
  enfoque3d?: {
    clave: string;
    foco: readonly TerritoryId[];
    izquierda?: TerritoryId;
    derecha?: TerritoryId;
    /** No unir bordes opuestos con la copia del mapa (vistas de zonas y misión). */
    sinCopia?: boolean;
    /** Grados de inclinación (por defecto 34). */
    inclinacion?: number;
    /** Aire alrededor al encuadrar (más arriba y abajo para no quedar bajo las tarjetas). */
    margen?: MargenEncuadre;
    /** Zoom máximo de este encuadre (los demás usan el normal). */
    zoomMax?: number;
    /** Pelea de dados: apaga más lo que no pelea y oculta los círculos del mapa. */
    pelea?: boolean;
  } | null;
  /** Batalla en curso: encuadra los dos territorios y pinta `contenido` encima (se restaura al acabar). */
  batalla?: {
    clave: number;
    origen: TerritoryId;
    destino: TerritoryId;
    /** Recibe `medir`, que da dónde quedan los territorios con la cámara ya acercada. */
    contenido: (medir: () => GeometriaBatalla | null) => ReactNode;
  } | null;
  /** Zonas perfiladas con su nombre (vista de misión). */
  zonasResaltadas?: readonly ZonaMapa[];
  /** Con esto se ven solo los nombres de estos territorios. */
  nombresDe?: readonly TerritoryId[] | null;
  onHover?: (territorio: TerritoryId | null, sobreCirculo: boolean) => void;
  /** El mapa ya se ve. */
  alCargar?: () => void;
  /** Recursos ya cargados (pruebas y demostraciones); si falta, se cargan por `mapaId`. */
  recursos?: RecursosMapa;
}

/** Gesto en curso: desde que baja el primer puntero hasta que suben todos. */
interface Gesto {
  inicio: Punto;
  ultimo: Punto;
  objetivo: TerritoryId | null;
  /** Placa de zona bajo el dedo. */
  zona: string | null;
  arrastrando: boolean;
  /** Hubo dos o más punteros: nunca es un toque. */
  multiple: boolean;
}

export function MapView({
  mapaId,
  estado,
  onToque,
  onZona,
  camaraRef,
  misTerritorios = [],
  mostrarNombres = false,
  onHover,
  alCargar,
  llenar = false,
  margenMar = 0,
  superposicion = null,
  flotantes = [],
  batalla = null,
  enfoque3d = null,
  flechas,
  estallidos,
  colocacion,
  origenesAtaque,
  viaje = null,
  gesta = null,
  dinamica = null,
  decorado = "",
  antiguo = null,
  zonasResaltadas,
  nombresDe = null,
  parpadeo,
  recursos,
}: MapViewProps) {
  const vistaRef = useRef<HTMLDivElement>(null);
  const lienzoRef = useRef<HTMLDivElement>(null);
  const [cargados, setCargados] = useState<{ id: string; recursos: RecursosMapa } | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [escena, setEscena] = useState<Escena | null>(null);
  const superRef = useRef<HTMLDivElement>(null);
  const tresRef = useRef<HTMLDivElement>(null);
  const postura = useRef<ControlPostura | null>(null);
  const alToque = useRef(onToque);
  const alHover = useRef(onHover);
  const alZona = useRef(onZona);
  const cargado = useRef(alCargar);
  const llenarRef = useRef(llenar);

  useEffect(() => {
    alToque.current = onToque;
    alHover.current = onHover;
    alZona.current = onZona;
    cargado.current = alCargar;
    llenarRef.current = llenar;
  }, [onToque, onHover, onZona, alCargar, llenar]);
  useEffect(() => {
    if (escena) cargado.current?.();
  }, [escena]);

  const conTinta = antiguo !== null;
  const bosques = antiguo?.bosques;
  useEffect(() => {
    if (bosques) escena?.plantar(bosques);
  }, [escena, bosques]);

  // Carga del SVG y las anclas (salvo que lleguen ya por `recursos`).
  useEffect(() => {
    if (recursos) return;
    let vigente = true;
    cargarRecursosMapa(mapaId, conTinta)
      .then((r) => {
        if (!vigente) return;
        setFallo(null);
        setCargados({ id: mapaId, recursos: r });
      })
      .catch((e: unknown) => {
        if (vigente) setFallo(e instanceof Error ? e.message : String(e));
      });
    return () => {
      vigente = false;
    };
  }, [mapaId, recursos, conTinta]);

  const listos = recursos ?? (cargados?.id === mapaId ? cargados.recursos : null);

  // El SVG se inserta una sola vez por mapa; después solo cambian atributos y clases.
  useLayoutEffect(() => {
    const vista = vistaRef.current;
    const lienzo = lienzoRef.current;
    if (!vista || !lienzo || !listos) return;
    const nueva = crearEscena(vista, lienzo, listos, conTinta);
    setEscena(nueva);
    return () => {
      nueva.destruir();
      setEscena(null);
    };
  }, [listos, conTinta]);

  useEffect(() => {
    escena?.cubrir(llenar);
    escena?.margenMar(margenMar);
  }, [escena, llenar, margenMar]);

  // La superposición sigue al territorio mientras la cámara se mueve (sin pasar por React). Se mide
  // dónde quedó su círculo en pantalla: con el mapa girado o inclinado el ancla «plana» no sirve. Tras
  // cada cambio sigue midiendo un momento, lo que dura la transición del giro (CSS).
  const idSuper = superposicion?.territorio ?? null;
  const clave3dSuper = enfoque3d?.clave ?? null;
  useLayoutEffect(
    () => seguirTerritorio(escena, idSuper, superRef, vistaRef),
    [escena, idSuper, clave3dSuper],
  );

  // Vista 3D: encuadra, inclina y (si hay izquierda y derecha) gira; al salir todo vuelve.
  const clave3d = enfoque3d?.clave ?? null;
  const foco3d = useRef(enfoque3d);
  useLayoutEffect(() => {
    foco3d.current = enfoque3d;
  });
  // Cámara de antes del primer enfoque: se recupera solo cuando ya no queda ninguno (de origen a
  // ataque se encadenan enfoques y cancelar debe volver a la vista original, no a la intermedia).
  const camaraBase = useRef<Camara | null>(null);
  useLayoutEffect(() => {
    const tres = tresRef.current;
    const e = foco3d.current;
    if (!escena || !tres) return;
    const tablero = (postura.current ??= controlarPostura(tres));
    const inclinar = (destino: Postura) =>
      tablero.ir(destino, dur(850), (p) => escena.girarInsignias(-p.giro));
    escena.pelea(clave3d !== null && e?.pelea === true);
    // Ataque entre bordes opuestos (Alaska ↔ Kamchatka): una copia del mapa pegada al borde pone al
    // objetivo junto al origen y la cámara se acerca a los dos, como si el mapa fuera continuo.
    // Cada territorio del foco que está «al otro lado» del primero (el origen) se ve en la copia.
    const primero = clave3d !== null ? e?.foco[0] : undefined;
    let lado: -1 | 0 | 1 = 0;
    const desplazados: Record<string, number> = {};
    if (primero !== undefined && e && !e.sinCopia) {
      for (const id of e.foco.slice(1)) {
        const l = escena.ladoEnvolver(primero, id);
        if (l === 0 || (lado !== 0 && l !== lado)) continue;
        lado = l;
        desplazados[id] = l * escena.anchoMapa();
      }
    }
    // La copia se quita cuando la cámara ya volvió (si no, se vería mar a mitad de camino).
    let quitarCopia = 0;
    if (lado === 0) quitarCopia = window.setTimeout(() => escena.envolver(0), dur(900));
    if (clave3d === null || !e) {
      inclinar({ giro: 0, inclinacion: 0 });
      // La vista original se olvida al llegar, no al salir: si otro enfoque empieza durante el regreso,
      // la posición intermedia quedaba guardada como original y el zoom ya no volvía.
      const base = camaraBase.current;
      if (base) escena.irACamara(base, dur(850));
      const olvidar = window.setTimeout(() => (camaraBase.current = null), dur(850) + 50);
      return () => {
        window.clearTimeout(quitarCopia);
        window.clearTimeout(olvidar);
      };
    }
    camaraBase.current ??= escena.camara();
    if (lado !== 0) escena.envolver(lado, desplazados);
    escena.zoomMaximo(e.zoomMax ?? null);
    // Giro para dejar origen y objetivo en horizontal (con la copia del mapa no se gira: las
    // posiciones en la copia se calculan sin rotación).
    const girado = lado === 0 && e.izquierda !== undefined && e.derecha !== undefined;
    const giro = girado ? -escena.angulo(e.izquierda as string, e.derecha as string) : 0;
    escena.encuadrar(
      e.foco,
      dur(850),
      desplazados,
      e.margen,
      girado ? { giro, inclinacion: e.inclinacion ?? 0 } : undefined,
    );
    inclinar({ giro, inclinacion: e.inclinacion ?? 0 });
    return () => {
      window.clearTimeout(quitarCopia);
      escena.zoomMaximo(null);
    };
  }, [escena, clave3d]);

  useEffect(() => () => postura.current?.parar(), []);

  // Los dados se montan cuando la cámara ya llegó a su sitio: si no, se medían los territorios a
  // mitad del movimiento y los dados caían fuera de lugar. Se mira de verdad que el foco esté quieto
  // (un equipo lento tarda más que la animación) y cada cambio de enfoque empieza de cero: salir y
  // volver deprisa al mismo ataque no vale como «ya estaba». Con la cámara quieta (tirada siguiente),
  // sin espera.
  const [listaPara, setListaPara] = useState<string | null>(null);
  useEffect(() => {
    const ids = foco3d.current?.foco ?? [];
    const medir = () => ids.map((id) => (escena ? centroEnPantalla(escena, id) : null));
    let previas = medir();
    let quietas = 0;
    const desde = performance.now();
    const t = window.setInterval(() => {
      const ahora = medir();
      const igual = ahora.every((p, i) => {
        const q = previas[i];
        return !p || !q ? p === q : Math.hypot(p.x - q.x, p.y - q.y) < 0.5;
      });
      quietas = igual ? quietas + 1 : 0;
      previas = ahora;
      const lleva = performance.now() - desde;
      if (lleva < dur(850) || (quietas < 3 && lleva < dur(850) + 2000)) return;
      window.clearInterval(t);
      setListaPara(clave3d ?? "");
    }, 40);
    return () => {
      window.clearInterval(t);
      setListaPara(null);
    };
  }, [escena, clave3d]);
  const camaraLista = listaPara === (clave3d ?? "");

  // Batalla: dónde quedan los dos territorios en pantalla (la vista 3D ya los encuadra).
  const origenBatalla = batalla?.origen ?? null;
  const destinoBatalla = batalla?.destino ?? null;
  const geoBatalla = (): GeometriaBatalla | null => {
    if (!escena || origenBatalla === null || destinoBatalla === null) return null;
    const o = centroEnPantalla(escena, origenBatalla);
    const d = centroEnPantalla(escena, destinoBatalla);
    const g = escena.geometria();
    return o && d ? { origen: o, destino: d, ancho: g.vistaAncho, alto: g.vistaAlto } : null;
  };

  const claveEstallidos = estallidos?.clave ?? null;
  const idsEstallidos = estallidos?.ids.join(",") ?? "";
  useEffect(() => {
    if (!escena || claveEstallidos === null || idsEstallidos === "") return;
    for (const id of idsEstallidos.split(",")) escena.estallar(id);
  }, [escena, claveEstallidos, idsEstallidos]);

  const claveColocacion = colocacion?.clave ?? null;
  const idColocacion = colocacion?.id ?? "";
  const nColocacion = colocacion?.n ?? 0;
  useEffect(() => {
    if (!escena || claveColocacion === null || nColocacion <= 0) return;
    escena.sumar(idColocacion, nColocacion);
  }, [escena, claveColocacion, idColocacion, nColocacion]);

  const firmaFlechas = JSON.stringify(flechas ?? []);
  useEffect(() => {
    escena?.flechas(JSON.parse(firmaFlechas) as Flecha[]);
  }, [escena, firmaFlechas]);

  const clavesParpadeo = (parpadeo ?? []).join(",");
  useEffect(() => {
    const lienzo = lienzoRef.current;
    if (!escena || !lienzo || clavesParpadeo === "") return;
    const caminos = clavesParpadeo
      .split(",")
      .map((id) => lienzo.querySelector(`path.territorio[id="${CSS.escape(id)}"]`))
      .filter((c): c is Element => c !== null);
    for (const c of caminos) c.classList.add("parpadeo");
    return () => {
      for (const c of caminos) c.classList.remove("parpadeo");
    };
  }, [escena, clavesParpadeo]);

  // Antes de aplicar el estado: el cambio de color ya sabe por dónde entra.
  useEffect(() => {
    if (origenesAtaque) escena?.origenesAtaque(origenesAtaque);
  }, [escena, origenesAtaque]);

  // También antes del estado: el número del bombardeado no baja hasta que cae el misil. Lo que ya había
  // pasado al abrir la pantalla no se repite.
  const dinamicaVista = useRef<string | null | undefined>(undefined);
  const firmaDinamica = JSON.stringify(dinamica);
  useEffect(() => {
    if (!escena) return;
    const d = JSON.parse(firmaDinamica) as DinamicaMapa | null;
    if (dinamicaVista.current === undefined) dinamicaVista.current = d?.clave ?? null;
    const nueva = d !== null && d.clave !== dinamicaVista.current;
    if (nueva && !d.enEspera) dinamicaVista.current = d.clave;
    escena.dinamica(nueva ? d : null);
  }, [escena, firmaDinamica]);

  // Antes del estado: el castillo que se compra no asoma hasta que se levanta.
  const gestaVista = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (!escena) return;
    const clave = gesta?.clave ?? null;
    const primera = gestaVista.current === undefined;
    if (clave === null && !primera) return;
    if (!primera && gesta && clave !== gestaVista.current) escena.gesta(gesta);
    gestaVista.current = clave;
  }, [escena, gesta]);

  useEffect(() => {
    escena?.aplicarEstado(estado);
  }, [escena, estado]);

  // Lo que ya había pasado al abrir la pantalla no se repite, ni lo que se tapó durante una batalla.
  const viajeVisto = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (!escena) return;
    if (viajeVisto.current === undefined) {
      viajeVisto.current = viaje?.clave ?? null;
      return;
    }
    if (!viaje || viaje.clave === viajeVisto.current) return;
    viajeVisto.current = viaje.clave;
    escena.viajar(viaje.desde, viaje.hasta, viaje.glifo);
  }, [escena, viaje]);

  useEffect(() => escena?.decorar(decorado), [escena, decorado]);

  const firmaZonas = JSON.stringify(zonasResaltadas ?? []);
  useEffect(() => {
    escena?.zonas(JSON.parse(firmaZonas) as ZonaMapa[]);
  }, [escena, firmaZonas]);

  const firmaNombres = nombresDe === null ? null : nombresDe.join(",");
  useEffect(() => {
    escena?.soloNombres(firmaNombres === null ? null : firmaNombres.split(","));
  }, [escena, firmaNombres]);

  // Tamaño de la vista.
  useEffect(() => {
    const vista = vistaRef.current;
    if (!escena || !vista || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(() => escena.medir());
    obs.observe(vista);
    return () => obs.disconnect();
  }, [escena]);

  // Operaciones de la cámara (botones y control externo).
  const centro = (e: Escena): Punto => ({
    x: e.geometria().vistaAncho / 2,
    y: e.geometria().vistaAlto / 2,
  });
  const acercar = () => {
    if (escena)
      escena.fijarCamara(
        zoomPorFactor(escena.camara(), escena.geometria(), PASO_ZOOM, centro(escena)),
      );
  };
  const alejar = () => {
    if (escena)
      escena.fijarCamara(
        zoomPorFactor(escena.camara(), escena.geometria(), 1 / PASO_ZOOM, centro(escena)),
      );
  };
  const general = () => {
    if (escena) escena.fijarCamara(vistaGeneral(escena.geometria()));
  };

  const irAMisTerritorios = () => escena?.encuadrar(misTerritorios);

  useImperativeHandle(
    camaraRef,
    () => ({
      vistaGeneral: general,
      acercar,
      alejar,
      zoom: () => escena?.camara().zoom ?? 1,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [escena],
  );

  // Gestos con Pointer Events: un dedo arrastra, dos pellizcan, la rueda hace zoom.
  useEffect(() => {
    const vista = vistaRef.current;
    if (!escena || !vista) return;

    const punteros = new Map<number, Punto>();
    let gesto: Gesto | null = null;
    let ultimoToqueFondo: ToqueRegistrado | null = null;

    const local = (e: { clientX: number; clientY: number }): Punto => {
      const r = vista.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const enControles = (t: EventTarget | null) =>
      t instanceof Element && t.closest(".mapa-controles, .mapa-superposicion") !== null;

    const alBajar = (e: PointerEvent) => {
      if (enControles(e.target)) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // Un puntero primario nuevo significa que no queda ninguno apoyado: si se perdió algún pointerup
      // (capa que apareció encima, cambio de pantalla), el gesto atascado dejaba el mapa inmóvil.
      if (e.isPrimary && punteros.size > 0) {
        punteros.clear();
        gesto = null;
      }
      const p = local(e);
      punteros.set(e.pointerId, p);
      try {
        vista.setPointerCapture?.(e.pointerId);
      } catch {
        // sin captura: el gesto sigue igual
      }
      if (punteros.size === 1) {
        gesto = {
          inicio: p,
          ultimo: p,
          objetivo: escena.territorioEn(e.target, { x: e.clientX, y: e.clientY }),
          zona: zonaTocada(vista, { x: e.clientX, y: e.clientY }),
          arrastrando: false,
          multiple: false,
        };
      } else if (gesto) {
        gesto.multiple = true;
      }
    };

    const alMover = (e: PointerEvent) => {
      if (!punteros.has(e.pointerId) || !gesto) return;
      const antes = [...punteros.values()];
      const p = local(e);
      punteros.set(e.pointerId, p);
      if (punteros.size === 2) {
        const ahora = [...punteros.values()];
        const [a0, a1] = antes;
        const [b0, b1] = ahora;
        if (a0 && a1 && b0 && b1) {
          const par = (x: Punto, y: Punto): ParDePuntos => [x, y];
          escena.fijarCamara(
            pellizcar(escena.camara(), escena.geometria(), par(a0, a1), par(b0, b1)),
          );
        }
        return;
      }
      if (gesto.multiple || punteros.size !== 1) return;
      if (
        !gesto.arrastrando &&
        superaUmbral(
          p.x - gesto.inicio.x,
          p.y - gesto.inicio.y,
          e.pointerType === "mouse" ? undefined : UMBRAL_TACTIL,
        )
      ) {
        gesto.arrastrando = true;
        gesto.ultimo = gesto.inicio;
      }
      if (gesto.arrastrando) {
        escena.fijarCamara(
          desplazar(
            escena.camara(),
            escena.geometria(),
            p.x - gesto.ultimo.x,
            p.y - gesto.ultimo.y,
            llenarRef.current ? 0.12 : 0,
          ),
          llenarRef.current ? 0.12 : 0,
        );
        gesto.ultimo = p;
      }
    };

    const alSubir = (e: PointerEvent) => {
      if (!punteros.has(e.pointerId)) return;
      punteros.delete(e.pointerId);
      try {
        vista.releasePointerCapture?.(e.pointerId);
      } catch {
        // ya no tenía la captura (el navegador la soltó): el toque cuenta igual
      }
      if (punteros.size > 0 || !gesto) return;
      const g = gesto;
      gesto = null;
      if (g.arrastrando || g.multiple) escena.rebotar();
      if (e.type === "pointercancel" || g.arrastrando || g.multiple) return;

      // Toque limpio.
      if (g.zona !== null && alZona.current) {
        alZona.current(g.zona);
        return;
      }
      const toque: ToqueRegistrado = { t: Date.now(), x: g.inicio.x, y: g.inicio.y };
      if (g.objetivo !== null) {
        ultimoToqueFondo = null;
        alToque.current(g.objetivo);
      } else if (esDobleToque(ultimoToqueFondo, toque)) {
        ultimoToqueFondo = null;
        escena.fijarCamara(vistaGeneral(escena.geometria()));
      } else {
        ultimoToqueFondo = toque;
        alToque.current(null);
      }
    };

    const alRueda = (e: WheelEvent) => {
      if (enControles(e.target)) return; // la rueda sobre los botones del mapa no hace zoom
      e.preventDefault();
      const unidad = e.deltaMode === 1 ? 0.05 : 0.0015;
      const factor = Math.exp(-e.deltaY * unidad);
      escena.fijarCamara(zoomPorFactor(escena.camara(), escena.geometria(), factor, local(e)));
    };

    // El cursor solo cuenta si está SOBRE el círculo (la insignia) de un territorio.
    const alPasar = (e: PointerEvent) => {
      // Con un botón pulsado se está arrastrando el mapa: no es pasar el cursor.
      if (e.pointerType !== "mouse" || e.buttons > 0 || !alHover.current) return;
      // Sobre la superposición (el selector) se conserva el territorio de debajo.
      if (e.target instanceof Element && e.target.closest(".mapa-superposicion")) return;
      const t = e.target instanceof Element ? e.target.closest("path.territorio") : null;
      const pos = t ? escena.posicionPantalla(t.id) : null;
      const p = local(e);
      const sobre = pos !== null && Math.hypot(p.x - pos.x, p.y - pos.y) <= RADIO_CIRCULO;
      alHover.current(t ? t.id : null, sobre);
    };
    const alSalir = () => alHover.current?.(null, false);
    vista.addEventListener("pointermove", alPasar);
    vista.addEventListener("pointerleave", alSalir);
    vista.addEventListener("pointerdown", alBajar);
    vista.addEventListener("pointermove", alMover);
    vista.addEventListener("pointerup", alSubir);
    vista.addEventListener("pointercancel", alSubir);
    vista.addEventListener("wheel", alRueda, { passive: false });
    return () => {
      vista.removeEventListener("pointermove", alPasar);
      vista.removeEventListener("pointerleave", alSalir);
      vista.removeEventListener("pointerdown", alBajar);
      vista.removeEventListener("pointermove", alMover);
      vista.removeEventListener("pointerup", alSubir);
      vista.removeEventListener("pointercancel", alSubir);
      vista.removeEventListener("wheel", alRueda);
    };
  }, [escena]);

  return (
    <div ref={vistaRef} className="mapa-vista" role="group" aria-label="Mapa">
      <div ref={tresRef} className="mapa-3d">
        <div
          ref={lienzoRef}
          className="mapa-lienzo"
          data-nombres={mostrarNombres || nombresDe !== null ? "si" : "no"}
        />
      </div>
      {!escena && (
        <p className="mapa-estado" role="status">
          {fallo ? "Este mapa no tiene dibujo." : "Cargando mapa…"}
        </p>
      )}
      {superposicion && (
        // Con key: al pasar a otro territorio el contenido se monta de nuevo (empieza su animación
        // y su espera contra el toque fantasma).
        <div ref={superRef} className="mapa-superposicion" key={superposicion.territorio}>
          {superposicion.contenido}
        </div>
      )}
      {flotantes.map((f) => (
        <Pegado
          key={f.territorio}
          escena={escena}
          vistaRef={vistaRef}
          territorio={f.territorio}
          clave={clave3dSuper}
        >
          {f.contenido}
        </Pegado>
      ))}
      {batalla && escena && camaraLista && (
        <div className="mapa-batalla">{batalla.contenido(geoBatalla)}</div>
      )}
      <div className="mapa-controles">
        <button type="button" onClick={acercar} aria-label="Acercar">
          +
        </button>
        <button type="button" onClick={alejar} aria-label="Alejar">
          −
        </button>
        <button type="button" onClick={general} aria-label="Vista general">
          🌐
        </button>
        <button type="button" onClick={irAMisTerritorios} aria-label="Ir a mis territorios">
          ⌂
        </button>
      </div>
    </div>
  );
}

/**
 * Placa «+N» bajo el punto. Las placas no capturan toques (taparían territorios): se miden. Si el punto cae
 * sobre el círculo de un territorio, gana el territorio.
 */
function zonaTocada(vista: Element, p: Punto): string | null {
  const dentro = (e: Element | null) => {
    const r = e?.getBoundingClientRect();
    return (
      r !== undefined &&
      r.width > 0 &&
      p.x >= r.left &&
      p.x <= r.right &&
      p.y >= r.top &&
      p.y <= r.bottom
    );
  };
  const placa = Array.from(vista.querySelectorAll("#bonos > g[data-continente]")).find(dentro);
  if (!placa) return null;
  if (Array.from(vista.querySelectorAll(".insignia rect")).some(dentro)) return null;
  return placa.getAttribute("data-continente");
}

/**
 * Mantiene `ref` sobre el círculo del territorio mientras la cámara se mueve (sin pasar por React): con
 * el mapa girado o inclinado el ancla «plana» no sirve, así que se mide dónde quedó en pantalla. Tras
 * cada cambio sigue midiendo un momento, lo que dura la transición del giro (CSS).
 */
/** Algo que sigue a un territorio. Con cada `clave` nueva (otro enfoque) vuelve a medir. */
function Pegado({
  escena,
  vistaRef,
  territorio,
  clave,
  children,
}: {
  escena: Escena | null;
  vistaRef: RefObject<HTMLDivElement | null>;
  territorio: TerritoryId;
  clave: string | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(
    () => seguirTerritorio(escena, territorio, ref, vistaRef),
    [escena, territorio, clave, vistaRef],
  );
  return (
    <div ref={ref} className="mapa-superposicion">
      {children}
    </div>
  );
}

function seguirTerritorio(
  escena: Escena | null,
  id: string | null,
  ref: RefObject<HTMLDivElement | null>,
  vistaRef: RefObject<HTMLDivElement | null>,
): (() => void) | undefined {
  if (!escena || id === null) return undefined;
  const poner = () => {
    const el = ref.current;
    const pos = centroEnPantalla(escena, id);
    if (!el || !pos) return;
    el.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    // Junto a un borde quedaba fuera de la pantalla o bajo los botones (Nueva Zelanda, Groenlandia).
    const vista = vistaRef.current?.getBoundingClientRect();
    const caja = el.firstElementChild?.getBoundingClientRect();
    if (!vista || !caja) return;
    const [dx, dy] = meterEnZonaLibre(
      { x: caja.left - vista.left, y: caja.top - vista.top, ancho: caja.width, alto: caja.height },
      { ancho: vista.width, alto: vista.height },
    );
    if (dx !== 0 || dy !== 0) el.style.transform = `translate(${pos.x + dx}px, ${pos.y + dy}px)`;
  };
  let marco = 0;
  const hasta = performance.now() + 1100;
  const seguir = () => {
    poner();
    marco = performance.now() < hasta ? requestAnimationFrame(seguir) : 0;
  };
  seguir();
  const baja = escena.alCambiarCamara(poner);
  return () => {
    cancelAnimationFrame(marco);
    baja();
  };
}

/**
 * Centro en pantalla (px de la vista) del círculo de un territorio, medido en el DOM: con la vista
 * girada o inclinada el ancla «plana» no coincide. Sin diseño (pruebas), el ancla.
 */
function centroEnPantalla(escena: Escena, id: string): { x: number; y: number } | null {
  const ins = document.querySelector(`.mapa-vista .insignia[data-territorio="${CSS.escape(id)}"]`);
  const marco = ins?.closest(".mapa-vista")?.getBoundingClientRect();
  const r = ins?.getBoundingClientRect();
  // Visto en la copia del mapa (ataque entre bordes): la insignia ya está corrida; el ancla no.
  const corrido = escena.desplazamiento(id) * escena.escala();
  if (!r || !marco || r.width === 0) {
    const p = escena.posicionPantalla(id);
    return p && { x: p.x + corrido, y: p.y };
  }
  return { x: r.left + r.width / 2 - marco.left, y: r.top + r.height / 2 - marco.top };
}
