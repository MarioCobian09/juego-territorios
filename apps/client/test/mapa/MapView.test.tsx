import { createRef } from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MapView } from "../../src/mapa/MapView";
import { tamanoInsignia } from "../../src/mapa/camara";

// La vista simulada mide 800×400: el tamaño base de las insignias sale de su geometría.
const BASE = tamanoInsignia({ mapaAncho: 400, mapaAlto: 200, vistaAncho: 800, vistaAlto: 400 });
import type { CamaraControl, EstadoMapa } from "../../src/mapa/MapView";
import type { DinamicaMapa } from "../../src/mapa/tipos";
import { cargarRecursosMapa, type RecursosMapa } from "../../src/mapa/recursos";
import { cargarMapa } from "../../src/mapa/datos";

// SVG mínimo con las capas del formato (SPEC-MAP-001 §2.1): dos territorios y una ruta.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" width="400" height="200">
<g id="mar"><rect x="0" y="0" width="400" height="200" fill="#123"/></g>
<g id="rutas"><path data-ruta="a|b" d="M90,50L110,50"/><path data-ruta="b|c" d="M200,50L220,50"/></g>
<g id="tierra"><g id="territorios">
<path id="a" class="territorio" data-continente="x" fill="#cccccc" d="M0,0L100,0L100,100L0,100Z"/>
<path id="b" class="territorio" data-continente="x" fill="#cccccc" d="M110,0L200,0L200,100L110,100Z"/>
</g><g id="continentes"/></g>
<g id="nombres"/></svg>`;

const recursos: RecursosMapa = {
  svg: SVG,
  ancho: 400,
  alto: 200,
  anclas: { a: [50, 50], b: [150, 50] },
};

const estadoBase: EstadoMapa = {
  a: { color: "#ff0000", ejercitos: 5, emblema: "●" },
  b: { color: "#0000ff", ejercitos: 12, emblema: "▲" },
};

// En jsdom no hay diseño: la vista mide 800×400, es decir, escala base 2 para un mapa de 400×200.
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => 800,
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => 400,
  });
});
afterEach(() => {
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)["clientWidth"];
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)["clientHeight"];
});

function montar(estado: EstadoMapa = estadoBase) {
  const onToque = vi.fn();
  const camara = createRef<CamaraControl>();
  const r = render(
    <MapView
      mapaId="prueba"
      estado={estado}
      onToque={onToque}
      camaraRef={camara}
      recursos={recursos}
    />,
  );
  const vista = r.container.querySelector<HTMLElement>(".mapa-vista")!;
  const camino = (id: string) => r.container.querySelector<SVGPathElement>(`path#${id}`)!;
  return { ...r, onToque, camara, vista, camino };
}

const base = (x: number, y: number, id = 1) => ({
  clientX: x,
  clientY: y,
  pointerId: id,
  button: 0,
  pointerType: "mouse",
});

function tocar(objetivo: Element, x: number, y: number) {
  fireEvent.pointerDown(objetivo, base(x, y));
  fireEvent.pointerUp(objetivo, base(x, y));
}

/** Escala del SVG (`scale(…)` de su transform) y de una insignia. */
function escalaDe(transform: string): number {
  const m = /scale\(([^)]+)\)/.exec(transform);
  return Number(m?.[1]);
}

describe("MapView: pintado", () => {
  it("SPEC-UX-001 CA-1: pinta el color y el número de cada territorio", () => {
    const { camino, container } = montar();
    expect(camino("a").style.fill).toBe("rgb(255, 0, 0)");
    expect(camino("b").style.fill).toBe("rgb(0, 0, 255)");
    const num = (id: string) =>
      container.querySelector(`.insignia[data-territorio="${id}"] .insignia-numero`)?.textContent;
    expect(num("a")).toBe("5");
    expect(num("b")).toBe("12");
    expect(
      container.querySelector(`.insignia[data-territorio="a"] .insignia-emblema`)?.textContent,
    ).toBe("●");
  });

  it("el cambio pendiente muestra el total (5 + 3 = 8) y marca la insignia como pendiente", () => {
    const { container } = montar({ ...estadoBase, a: { ...estadoBase["a"]!, cambio: 3 } });
    expect(
      container.querySelector(`.insignia[data-territorio="a"] .insignia-numero`)?.textContent,
    ).toBe("8");
    expect(
      container.querySelector(`.insignia[data-territorio="a"]`)?.classList.contains("pendiente"),
    ).toBe(true);
  });

  it("ADR-0046: el número del bombardeado espera al misil mientras hay algo delante", () => {
    const { rerender, container, onToque } = montar();
    const numero = () =>
      container.querySelector(`.insignia[data-territorio="b"] .insignia-numero`)?.textContent;
    const pintar = (ejercitos: number, enEspera: boolean | null) =>
      rerender(
        <MapView
          mapaId="prueba"
          estado={{ ...estadoBase, b: { ...estadoBase["b"]!, ejercitos } }}
          onToque={onToque}
          recursos={recursos}
          dinamica={
            enEspera === null
              ? null
              : { clave: "7", tipo: "bomba", territorio: "b", desde: "a", quitados: 6, enEspera }
          }
        />,
      );
    pintar(12, null);
    pintar(6, true);
    expect(numero()).toBe("12");
    pintar(6, false);
    expect(numero()).toBe("6");
    // Lo mismo no se repite, y el número vuelve a seguir al estado.
    pintar(9, false);
    expect(numero()).toBe("9");
  });

  it("ADR-0046: si el turno sigue sin que se viera el misil, el número no se queda atrás", () => {
    const { rerender, container, onToque } = montar();
    const pintar = (dinamica: DinamicaMapa | null) =>
      rerender(
        <MapView
          mapaId="prueba"
          estado={{ ...estadoBase, b: { ...estadoBase["b"]!, ejercitos: 6 } }}
          onToque={onToque}
          recursos={recursos}
          dinamica={dinamica}
        />,
      );
    pintar({ clave: "8", tipo: "bomba", territorio: "b", enEspera: true });
    pintar(null);
    expect(
      container.querySelector(`.insignia[data-territorio="b"] .insignia-numero`)?.textContent,
    ).toBe("6");
  });

  it("ADR-0046: lo blindado lleva su placa, y arsenal y puerto se construyen en el mapa", () => {
    const { rerender, container, onToque } = montar({
      a: { ...estadoBase["a"]!, blindado: true, lugar: "arsenal" },
      b: { ...estadoBase["b"]!, lugar: "puerto" },
    });
    expect(container.querySelectorAll(".insignia-placa")).toHaveLength(1);
    expect(container.querySelector('.arsenal[data-territorio="a"]')).not.toBeNull();
    expect(container.querySelector('.puerto[data-territorio="b"]')).not.toBeNull();
    rerender(<MapView mapaId="prueba" estado={estadoBase} onToque={onToque} recursos={recursos} />);
    expect(container.querySelector(".insignia-placa")).toBeNull();
    expect(container.querySelector<SVGElement>(".arsenal")?.style.display).toBe("none");
  });

  it("el SVG se inserta una sola vez: cambiar el estado solo cambia atributos", () => {
    const { rerender, container, onToque, camino } = montar();
    const svg = container.querySelector("svg");
    const a = camino("a");
    rerender(
      <MapView
        mapaId="prueba"
        estado={{ ...estadoBase, a: { ...estadoBase["a"]!, color: "#00ff00", ejercitos: 9 } }}
        onToque={onToque}
        recursos={recursos}
      />,
    );
    expect(container.querySelectorAll("svg")).toHaveLength(1);
    expect(container.querySelector("svg")).toBe(svg);
    expect(camino("a")).toBe(a);
    expect(a.style.fill).toBe("rgb(0, 255, 0)");
    expect(
      container.querySelector(`.insignia[data-territorio="a"] .insignia-numero`)?.textContent,
    ).toBe("9");
  });

  it("SPEC-UX-001 CA-1: resaltados, #capa-seleccion y rutas marítimas del seleccionado", () => {
    const { container, camino, rerender, onToque } = montar({
      a: { ...estadoBase["a"]!, resaltado: "seleccionado" },
      b: { ...estadoBase["b"]!, resaltado: "destino" },
    });
    const sel = container.querySelectorAll("#capa-seleccion path");
    expect(sel).toHaveLength(1);
    expect(sel[0]?.getAttribute("data-territorio")).toBe("a");
    expect(container.querySelectorAll("#capa-resaltes .resalte-destino")).toHaveLength(1);
    expect(camino("a").classList.contains("res-seleccionado")).toBe(true);
    const rutas = container.querySelectorAll("#rutas path");
    expect(rutas[0]?.classList.contains("ruta-activa")).toBe(true);
    expect(rutas[1]?.classList.contains("ruta-activa")).toBe(false);

    rerender(
      <MapView
        mapaId="prueba"
        estado={{ a: { ...estadoBase["a"]!, resaltado: "atenuado" }, b: estadoBase["b"]! }}
        onToque={onToque}
        recursos={recursos}
      />,
    );
    expect(container.querySelectorAll("#capa-seleccion path")).toHaveLength(0);
    expect(container.querySelectorAll("#rutas .ruta-activa")).toHaveLength(0);
    expect(camino("a").classList.contains("res-atenuado")).toBe(true);
  });
});

describe("MapView: toques y arrastre", () => {
  it("emite onToque con el id del territorio tocado y null en el fondo", () => {
    const { camino, onToque, container } = montar();
    tocar(camino("b"), 300, 100);
    expect(onToque).toHaveBeenLastCalledWith("b");
    tocar(container.querySelector("#mar rect")!, 700, 350);
    expect(onToque).toHaveBeenLastCalledWith(null);
    expect(onToque).toHaveBeenCalledTimes(2);
  });

  it("SPEC-UX-001 CA-2: un arrastre de más de 6 px nunca dispara onToque", () => {
    const { camino, onToque, camara, container } = montar();
    act(() => camara.current?.acercar());
    const svg = container.querySelector("svg")!;
    const antes = svg.getAttribute("viewBox");
    fireEvent.pointerDown(camino("a"), base(100, 100));
    fireEvent.pointerMove(camino("a"), base(107, 100));
    fireEvent.pointerUp(camino("a"), base(107, 100));
    expect(onToque).not.toHaveBeenCalled();
    expect(svg.getAttribute("viewBox")).not.toBe(antes);
  });

  it("un movimiento de 6 px o menos sigue siendo un toque y no mueve el mapa", () => {
    const { camino, onToque, camara, container } = montar();
    act(() => camara.current?.acercar());
    const antes = container.querySelector("svg")!.getAttribute("viewBox");
    fireEvent.pointerDown(camino("a"), base(100, 100));
    fireEvent.pointerMove(camino("a"), base(106, 100));
    fireEvent.pointerUp(camino("a"), base(106, 100));
    expect(onToque).toHaveBeenCalledWith("a");
    expect(container.querySelector("svg")!.getAttribute("viewBox")).toBe(antes);
  });

  it("la rueda hace zoom y los botones también", () => {
    const { vista, camara, getByLabelText } = montar();
    expect(camara.current?.zoom()).toBe(1);
    fireEvent.wheel(vista, { deltaY: -300, clientX: 400, clientY: 200 });
    expect(camara.current?.zoom()).toBeGreaterThan(1);
    fireEvent.click(getByLabelText("Vista general"));
    expect(camara.current?.zoom()).toBe(1);
    fireEvent.click(getByLabelText("Acercar"));
    expect(camara.current?.zoom()).toBe(1.5);
    fireEvent.click(getByLabelText("Alejar"));
    expect(camara.current?.zoom()).toBe(1);
  });

  it("el pellizco con dos punteros hace zoom y no dispara onToque", () => {
    const { vista, camino, camara, onToque } = montar();
    fireEvent.pointerDown(camino("a"), base(300, 200, 1));
    fireEvent.pointerDown(camino("a"), base(500, 200, 2));
    fireEvent.pointerMove(vista, base(200, 200, 1));
    fireEvent.pointerMove(vista, base(600, 200, 2));
    expect(camara.current?.zoom()).toBe(2);
    fireEvent.pointerUp(vista, base(200, 200, 1));
    fireEvent.pointerUp(vista, base(600, 200, 2));
    expect(onToque).not.toHaveBeenCalled();
  });

  it("doble toque en el fondo vuelve a la vista general", () => {
    const { container, camara } = montar();
    const mar = container.querySelector("#mar rect")!;
    act(() => camara.current?.acercar());
    expect(camara.current?.zoom()).toBe(1.5);
    tocar(mar, 700, 350);
    tocar(mar, 702, 351);
    expect(camara.current?.zoom()).toBe(1);
  });
});

describe("MapView: insignias que crecen con √zoom, con tope", () => {
  it("SPEC-UX-004 CA-4: la insignia mide 1× a zoom 1× y no pasa de 1,35× al acercar", () => {
    const { container, camara } = montar();
    const medida = () => {
      const svg = container.querySelector("svg")!;
      // Píxeles de pantalla por unidad del mapa: ancho del SVG entre el ancho de su viewBox.
      const s = parseFloat(svg.style.width) / Number(svg.getAttribute("viewBox")!.split(" ")[2]);
      const k = escalaDe(
        container.querySelector(".insignia[data-territorio='a']")!.getAttribute("transform")!,
      );
      return { s, enPantalla: s * k, zoom: camara.current?.zoom() };
    };
    const uno = medida();
    expect(uno.s).toBe(2); // 800/400
    expect(uno.enPantalla).toBeCloseTo(BASE, 10);
    for (let i = 0; i < 2; i++) act(() => camara.current?.acercar());
    const medio = medida();
    expect(medio.zoom).toBe(2.25);
    expect(medio.s).toBe(4.5);
    expect(medio.enPantalla).toBeCloseTo(1.35 * BASE, 10);
    for (let i = 0; i < 4; i++) act(() => camara.current?.acercar());
    const cuatro = medida();
    expect(cuatro.zoom).toBe(4);
    expect(cuatro.s).toBe(8);
    expect(cuatro.enPantalla).toBeCloseTo(1.35 * BASE, 10);
  });

  it("la insignia queda en el ancla del territorio", () => {
    const { container } = montar();
    expect(
      container.querySelector(".insignia[data-territorio='b']")!.getAttribute("transform"),
    ).toMatch(/^translate\(150 50\)/);
  });
});

describe.each(["mundo", "clasico"])("mapa real «%s»", (id) => {
  it("no hay territorios huérfanos: cada territorio tiene <path> y ancla", async () => {
    const real = await cargarRecursosMapa(id);
    const def = cargarMapa(id);
    const doc = new DOMParser().parseFromString(real.svg, "image/svg+xml");
    const ids = new Set(
      Array.from(doc.querySelectorAll("#territorios path.territorio")).map((p) => p.id),
    );
    for (const t of def.territories) {
      expect(ids.has(t.id), `falta <path id="${t.id}">`).toBe(true);
      expect(real.anclas[t.id], `falta el ancla de ${t.id}`).toBeDefined();
    }
    expect(ids.size).toBe(def.territories.length);
    expect(Object.keys(real.anclas)).toHaveLength(def.territories.length);
    expect(real.ancho).toBeGreaterThan(0);
    expect(real.alto).toBeGreaterThan(0);
  });

  it("se dibuja con una insignia por territorio", async () => {
    const def = cargarMapa(id);
    const estado: EstadoMapa = {};
    for (const t of def.territories) {
      estado[t.id] = { color: "#123456", ejercitos: 3, emblema: "●" };
    }
    const r = render(<MapView mapaId={id} estado={estado} onToque={() => {}} />);
    // Leer y suavizar un mapa real tarda más de 1 s (el plazo por defecto) con toda la suite en marcha.
    await vi.waitFor(() => expect(r.container.querySelector("svg")).not.toBeNull(), {
      timeout: 20_000,
    });
    expect(r.container.querySelectorAll(".insignia")).toHaveLength(def.territories.length);
    expect(r.container.querySelectorAll("path.territorio")).toHaveLength(def.territories.length);
  });
});

describe("MapView: rótulos y rueda sobre los botones", () => {
  it("SPEC-UX-004 CA-4: el nombre mide 16 px a cualquier zoom y queda bajo la insignia, centrado en su ancla", () => {
    const conNombre: RecursosMapa = {
      ...recursos,
      svg: SVG.replace(
        '<g id="nombres"/>',
        '<g id="nombres"><text data-territorio="a" x="40" y="45"><tspan x="40" dy="0">A</tspan></text></g>',
      ),
    };
    const { container, camara } = (() => {
      const camara = createRef<CamaraControl>();
      const r = render(
        <MapView
          mapaId="prueba"
          estado={estadoBase}
          onToque={() => {}}
          camaraRef={camara}
          recursos={conNombre}
        />,
      );
      return { container: r.container, camara };
    })();
    const transformada = () => {
      const t = container.querySelector<SVGTextElement>('#nombres text[data-territorio="a"]')!;
      return t.getAttribute("transform");
    };
    // Ancla (50, 50). 1×: escala 2 → nombre a 16/(10·2) = 0,8; borde superior a 14 + 3 px bajo el ancla,
    // línea base 12 px más abajo: 50 + 29/2 = 64,5.
    expect(transformada()).toBe("translate(50 64.5) scale(0.8) translate(-40 -45)");
    // 4×: escala 8 → nombre a 0,2; la insignia, 1,35 veces (18,9 px bajo el ancla): 50 + (18,9 + 3 + 12)/8.
    for (let i = 0; i < 6; i++) act(() => camara.current?.acercar());
    expect(transformada()).toBe("translate(50 54.2375) scale(0.2) translate(-40 -45)");
  });

  it("«Ir a mis territorios» encuadra los territorios dados y sin ellos vuelve a la vista general", () => {
    const camara = createRef<CamaraControl>();
    const { getByLabelText, rerender } = render(
      <MapView
        mapaId="prueba"
        estado={estadoBase}
        onToque={() => {}}
        camaraRef={camara}
        misTerritorios={["a"]}
        recursos={recursos}
      />,
    );
    const boton = getByLabelText("Ir a mis territorios");
    fireEvent.click(boton);
    expect(camara.current?.zoom()).toBe(4); // ancla ± 20: la caja cabe de sobra
    rerender(
      <MapView
        mapaId="prueba"
        estado={estadoBase}
        onToque={() => {}}
        camaraRef={camara}
        misTerritorios={[]}
        recursos={recursos}
      />,
    );
    fireEvent.click(getByLabelText("Ir a mis territorios"));
    expect(camara.current?.zoom()).toBe(1);
  });

  it("la rueda sobre los botones del mapa no hace zoom", () => {
    const { camara, getByLabelText } = montar();
    fireEvent.wheel(getByLabelText("Acercar"), { deltaY: -300, clientX: 400, clientY: 200 });
    expect(camara.current?.zoom()).toBe(1);
  });

  it("los dados esperan a la cámara también al salir y volver deprisa al mismo ataque", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
    try {
      const ataque = { clave: "a>b", foco: ["a", "b"], inclinacion: 0 };
      const vista = (enfocado: boolean) => (
        <MapView
          mapaId="prueba"
          estado={estadoBase}
          onToque={() => undefined}
          recursos={recursos}
          enfoque3d={enfocado ? ataque : null}
          batalla={
            enfocado
              ? { clave: 1, origen: "a", destino: "b", contenido: () => <i id="dados" /> }
              : null
          }
        />
      );
      const r = render(vista(true));
      const hayDados = () => r.container.querySelector("#dados") !== null;
      const pasa = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
      // Lo más que espera a una cámara que no se queda quieta: dur(850) + 2000 = 3105 ms.
      const TOPE = 3200;
      expect(hayDados()).toBe(false);
      pasa(TOPE);
      expect(hayDados()).toBe(true);
      r.rerender(vista(false));
      pasa(200);
      r.rerender(vista(true));
      pasa(200);
      expect(hayDados()).toBe(false);
      pasa(TOPE);
      expect(hayDados()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
