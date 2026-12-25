// Carga del SVG y de las anclas de cada mapa. Los archivos viven en `assets/mapas/` (fuera de
// apps/client) y se importan como texto con `import.meta.glob`, sin copiarlos: Vite los
// empaqueta como trozos que se piden solo al abrir ese mapa.

/** Lo que MapView necesita de un mapa: el SVG y dónde va la insignia de cada territorio. */
export interface RecursosMapa {
  svg: string;
  ancho: number;
  alto: number;
  /** Dirección de la imagen del terreno (luces y sombras); algunos mapas pueden no tenerla. */
  relieve?: string | undefined;
  /** Ancla (x, y) de cada territorio, en coordenadas del `viewBox`. */
  anclas: Record<string, readonly [number, number]>;
}

interface DatosCrudos {
  width: number;
  height: number;
  territories: { id: string; anchor: [number, number] }[];
}

const svgs = import.meta.glob("../../../../assets/mapas/*.svg", {
  query: "?raw",
  import: "default",
}) as Record<string, () => Promise<string>>;
const datos = import.meta.glob("../../../../assets/mapas/*.datos.json", {
  query: "?raw",
  import: "default",
}) as Record<string, () => Promise<string>>;

const relieves = import.meta.glob("../../../../assets/mapas/relieve/*.webp", {
  query: "?url",
  import: "default",
}) as Record<string, () => Promise<string>>;

function buscar(
  indice: Record<string, () => Promise<string>>,
  nombre: string,
): (() => Promise<string>) | undefined {
  const clave = Object.keys(indice).find((k) => k.endsWith(`/${nombre}`));
  return clave ? indice[clave] : undefined;
}

/** Convierte el JSON de datos del mapa en anclas por territorio. */
export function parsearRecursos(svg: string, textoDatos: string, relieve?: string): RecursosMapa {
  const d = JSON.parse(textoDatos) as DatosCrudos;
  const anclas: Record<string, readonly [number, number]> = {};
  for (const t of d.territories) anclas[t.id] = t.anchor;
  return { svg, ancho: d.width, alto: d.height, relieve, anclas };
}

/** Ids de los mapas con SVG disponible (`prueba` no tiene). */
export function mapasConSvg(): string[] {
  return Object.keys(svgs)
    .map((k) =>
      k
        .split("/")
        .pop()
        ?.replace(/\.svg$/, ""),
    )
    .filter((id): id is string => Boolean(id));
}

/**
 * Carga el SVG y las anclas del mapa. Rechaza si el mapa no tiene SVG. Con `antiguo`, el terreno va
 * dibujado en tinta (modo Reinos).
 */
export async function cargarRecursosMapa(id: string, antiguo = false): Promise<RecursosMapa> {
  const cargarSvg = buscar(svgs, `${id}.svg`);
  const cargarDatos = buscar(datos, `${id}.datos.json`);
  if (!cargarSvg || !cargarDatos) throw new Error(`El mapa «${id}» no tiene SVG`);
  const [svg, texto, relieve] = await Promise.all([
    cargarSvg(),
    cargarDatos(),
    (
      (antiguo ? buscar(relieves, `${id}-tinta.webp`) : undefined) ?? buscar(relieves, `${id}.webp`)
    )?.(),
  ]);
  return parsearRecursos(svg, texto, relieve);
}
