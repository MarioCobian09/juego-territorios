// El lienzo donde ocurre lo que pasa en 3D sobre el mapa (ADR-0046). Va en el mismo plano que el mapa,
// encima de él: se inclina, gira y tiembla con el tablero. Solo ocupa el trozo donde pasa algo y solo
// se pinta mientras dura; en reposo no gasta nada.
import {
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
} from "three";
import type { MeshBasicMaterial } from "three";
import {
  actoArmar,
  actoBarco,
  actoMisil,
  actoPlaca,
  actoRotura,
  type Acto,
  type DatosBarco,
  type DatosMisil,
  type Zona,
} from "./actos";
import {
  actoAsedio,
  actoMarcha,
  actoObra,
  type DatosAsedio,
  type DatosMarcha,
  type DatosObra,
} from "./actosReinos";
import { actoAvion, actoConvoy, type DatosAvion, type DatosConvoy } from "./actosTropas";
import { crearLuces, mirarMapa } from "./taller";

type Punto = readonly [number, number];

export interface Vista {
  /** Píxeles por unidad del mapa y dónde cae el (0, 0) del mapa, en px del lienzo. */
  escala: number;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  /** Grados que está girado el tablero, al revés (lo que hay que deshacer). */
  giro: number;
}

export interface Teatro {
  /** ¿Puede actuar? No, si el equipo resultó lento o perdió el 3D: quedan los dibujos planos. */
  listo(): boolean;
  misil(d: DatosMisil): void;
  armar(a: Punto, ka: number, k: number, color: string, ms: number): void;
  /** Un barco (por `clave`: el mismo no vuelve a zarpar) o `null` para retirarlo. */
  barco(clave: string | null, datos?: () => DatosBarco, llevaMs?: number): void;
  /** Tropas que van de un territorio a otro (ADR-0049). */
  avion(d: DatosAvion): void;
  convoy(d: DatosConvoy): void;
  placa(p: Punto, k: number, ms: number): void;
  romper(p: Punto, k: number, ms: number): void;
  /** Modo Reinos (ADR-0047). */
  marcha(d: DatosMarcha): void;
  asedio(d: DatosAsedio): void;
  obra(d: DatosObra): void;
  destruir(): void;
}

/** Tope de puntos que se pintan por cuadro: en pantallas muy densas baja la nitidez, no la fluidez. */
const PUNTOS_MAX = 2.6e6;
/** El lienzo crece a saltos: cambiarle el tamaño en cada cuadro es caro. */
const SALTO = 96;
/** Con este tiempo por cuadro (ms, de media) se considera un equipo lento. */
const LENTO_MS = 70;
/** Lo que se ve más allá de la vista cuando el tablero se inclina. */
const MARGEN = 0.3;

const SOMBRA = 0.4;

/** Se recuerda entre partidas: no vale la pena volver a intentarlo. */
let equipoLento = false;

export function crearTeatro(padre: HTMLElement, vista: () => Vista): Teatro | null {
  let pintor: WebGLRenderer;
  try {
    pintor = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    return null;
  }
  const lienzo = pintor.domElement;
  lienzo.className = "mapa-teatro";
  lienzo.style.display = "none";
  lienzo.setAttribute("aria-hidden", "true");
  padre.appendChild(lienzo);
  pintor.setClearColor(0x000000, 0);
  pintor.shadowMap.enabled = true;

  const escena = new Scene();
  const camara = new OrthographicCamera();
  const luces = crearLuces(60, 1024);
  escena.add(luces.cielo, luces.sol, luces.sol.target);
  // El suelo del mapa: tapa lo que queda por debajo (cascos, bolas de fuego) y recoge las sombras.
  const plano = new PlaneGeometry(1, 1);
  plano.rotateX(-Math.PI / 2);
  const tapa = new Mesh(plano, new ShadowMaterial({ opacity: 0 }));
  (tapa.material as unknown as MeshBasicMaterial).colorWrite = false;
  tapa.position.y = -0.05;
  tapa.renderOrder = -2;
  const sombra = new Mesh(plano, new ShadowMaterial({ opacity: SOMBRA, depthWrite: false }));
  sombra.receiveShadow = true;
  sombra.renderOrder = -1;
  for (const s of [tapa, sombra]) {
    s.scale.set(20_000, 1, 20_000);
    s.frustumCulled = false;
    escena.add(s);
  }

  interface EnEscena {
    acto: Acto;
    inicio: number;
  }
  const enEscena = new Set<EnEscena>();
  let barco: { clave: string; en: EnEscena; irse(): void } | null = null;
  let roto = false;
  let marco = 0;
  let previo = 0;
  let cuadro = 0;
  let medidos = 0;
  let suma = 0;
  let [w, h, densidad] = [0, 0, 0];

  lienzo.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    roto = true;
    parar();
  });

  const lado = (n: number, antes: number) =>
    antes >= n && antes <= n * 1.8 + SALTO ? antes : Math.ceil((n * 1.12) / SALTO) * SALTO;

  /** Pone el lienzo sobre la parte visible de `z`; `false` si no se ve nada. */
  const encajar = (z: Zona): boolean => {
    const v = vista();
    const [mx, my] = [v.ancho * MARGEN, v.alto * MARGEN];
    const x0 = Math.max(-mx, z.x0 * v.escala + v.x);
    const x1 = Math.min(v.ancho + mx, z.x1 * v.escala + v.x);
    const y0 = Math.max(-my, z.y0 * v.escala + v.y);
    const y1 = Math.min(v.alto + my, z.y1 * v.escala + v.y);
    if (!(x1 > x0 && y1 > y0)) return false;
    const [nw, nh] = [lado(x1 - x0, w), lado(y1 - y0, h)];
    const nd = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PUNTOS_MAX / (nw * nh)));
    if (nw !== w || nh !== h || nd !== densidad) {
      [w, h, densidad] = [nw, nh, nd];
      pintor.setPixelRatio(nd);
      pintor.setSize(w, h);
    }
    const izquierda = Math.round((x0 + x1 - w) / 2);
    const arriba = Math.round((y0 + y1 - h) / 2);
    lienzo.style.transform = `translate(${izquierda}px, ${arriba}px)`;
    const mapa = (px: number, origen: number) => (px - origen) / v.escala;
    mirarMapa(
      camara,
      {
        x0: mapa(izquierda, v.x),
        x1: mapa(izquierda + w, v.x),
        y0: mapa(arriba, v.y),
        y1: mapa(arriba + h, v.y),
      },
      v.giro,
    );
    return true;
  };

  const quitar = (e: EnEscena) => {
    enEscena.delete(e);
    escena.remove(e.acto.objeto);
    e.acto.liberar();
    if (barco?.en === e) barco = null;
  };

  const bucle = (ahora: number) => {
    marco = requestAnimationFrame(bucle);
    const pasado = ahora - previo;
    previo = ahora;
    // ¿Va fluido? (el primer cuadro prepara el 3D; una pausa larga es la pestaña oculta).
    if (++cuadro > 3 && pasado < 900) {
      suma += pasado;
      if (++medidos >= 24) {
        if (suma / medidos > LENTO_MS) equipoLento = true;
        suma = medidos = 0;
      }
    }
    const calma = [...enEscena].every((e) => e.acto.calma?.() === true);
    if (calma && cuadro % 3 !== 0) return;

    let zona: Zona | null = null;
    let ultimo: Acto | null = null;
    for (const e of [...enEscena]) {
      if (!e.acto.paso(performance.now() - e.inicio)) {
        quitar(e);
        continue;
      }
      const z = e.acto.zona();
      zona = zona
        ? {
            x0: Math.min(zona.x0, z.x0),
            y0: Math.min(zona.y0, z.y0),
            x1: Math.max(zona.x1, z.x1),
            y1: Math.max(zona.y1, z.y1),
          }
        : z;
      ultimo = e.acto;
      for (const n of e.acto.nubes) n.mirar(vista().giro);
    }
    if (!zona || !ultimo) return parar();
    const seVe = encajar(zona);
    lienzo.style.display = seVe ? "" : "none";
    if (!seVe) return;
    const f = ultimo.foco();
    luces.mirar(f.x, f.alto, f.z, f.lado);
    sombra.material.opacity = SOMBRA * (f.sombra ?? 1);
    pintor.render(escena, camara);
  };

  function parar(): void {
    cancelAnimationFrame(marco);
    marco = 0;
    lienzo.style.display = "none";
    for (const e of [...enEscena]) quitar(e);
    // Los programas quedan listos para la próxima; la memoria del lienzo se suelta.
    if (w > 0 && !roto) pintor.setSize(8, 8);
    w = h = 0;
  }

  const poner = (acto: Acto, inicio = performance.now()): EnEscena => {
    const e = { acto, inicio };
    enEscena.add(e);
    escena.add(acto.objeto);
    if (marco === 0) {
      cuadro = medidos = suma = 0;
      previo = performance.now();
      marco = requestAnimationFrame(bucle);
    }
    return e;
  };

  // Un ensayo sin público: el primer misil no puede esperar a que la gráfica prepare sus programas.
  const ensayo = window.setTimeout(() => {
    if (marco !== 0 || roto) return;
    const acto = actoMisil({
      ...{ a: [0, 0], b: [50, 0], ka: 1, k: 1, color: "#888888" },
      ...{ vueloMs: 100, explosionMs: 100, vuelta: 0 },
    });
    escena.add(acto.objeto);
    acto.paso(60);
    acto.paso(120);
    acto.objeto.traverse((o) => (o.visible = true));
    mirarMapa(camara, acto.zona());
    pintor.setSize(8, 8);
    pintor.render(escena, camara);
    escena.remove(acto.objeto);
    acto.liberar();
  }, 1200);

  return {
    listo: () => !roto && !equipoLento,
    misil: (d) => void poner(actoMisil(d)),
    armar: (a, ka, k, color, ms) => void poner(actoArmar(a, ka, k, color, ms)),
    avion: (d) => void poner(actoAvion(d)),
    convoy: (d) => void poner(actoConvoy(d)),
    placa: (p, k, ms) => void poner(actoPlaca(p, k, ms)),
    romper: (p, k, ms) => void poner(actoRotura(p, k, ms)),
    marcha: (d) => void poner(actoMarcha(d)),
    asedio: (d) => void poner(actoAsedio(d)),
    obra: (d) => void poner(actoObra(d)),
    barco(clave, datos, llevaMs = 0) {
      if (barco && barco.clave === clave) return;
      barco?.irse();
      barco = null;
      if (clave === null || !datos) return;
      const acto = actoBarco(datos());
      barco = { clave, en: poner(acto, performance.now() - llevaMs), irse: () => acto.irse() };
    },
    destruir() {
      window.clearTimeout(ensayo);
      parar();
      plano.dispose();
      for (const s of [tapa, sombra]) (s.material as ShadowMaterial).dispose();
      luces.sol.shadow.dispose();
      pintor.dispose();
      pintor.forceContextLoss();
      lienzo.remove();
    },
  };
}
