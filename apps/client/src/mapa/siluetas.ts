// Siluetas de un mapa para usarlas de decorado (fondo de la pantalla de inicio): solo la forma
// de cada territorio, sin etiquetas, olas ni filtros del SVG de juego.

export interface Silueta {
  id: string;
  continente: string;
  /** Trazado SVG (atributo `d`), en coordenadas del `viewBox` del mapa. */
  d: string;
}

/** Extrae id, continente y trazado de cada `<path class="territorio">` del SVG del mapa. */
export function extraerSiluetas(svg: string): Silueta[] {
  const resultado: Silueta[] = [];
  for (const [etiqueta] of svg.matchAll(/<path\b[^>]*\bclass="territorio"[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(etiqueta)?.[1];
    const continente = /\bdata-continente="([^"]+)"/.exec(etiqueta)?.[1];
    const d = /\bd="([^"]+)"/.exec(etiqueta)?.[1];
    if (id && continente && d) resultado.push({ id, continente, d });
  }
  return resultado;
}
