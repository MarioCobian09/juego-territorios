// Lectura mínima de los SVG de mapa que genera `generar.mjs`.

/** Anillos [[x, y], …] de un atributo `d` con órdenes M, L, Q y Z. */
export function anillos(d) {
  const r = [];
  let actual = [];
  for (const [, orden, resto] of d.matchAll(/([MLQZ])([^MLQZ]*)/gi)) {
    if (orden.toUpperCase() === "Z") continue;
    const n = (resto.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (orden.toUpperCase() === "M" && actual.length) {
      r.push(actual);
      actual = [];
    }
    for (let i = 0; i + 1 < n.length; i += 2) actual.push([n[i], n[i + 1]]);
  }
  if (actual.length) r.push(actual);
  return r;
}

export function territorios(svg) {
  return [...svg.matchAll(/<path id="([^"]+)" class="territorio"[^>]*? d="([^"]+)"/g)].map((m) => ({
    id: m[1],
    d: m[2],
    anillos: anillos(m[2]),
  }));
}

export const anillosDeTierra = (svg) => territorios(svg).flatMap((t) => t.anillos);

/** Placas de bono: también hay que esquivarlas. */
export function cajasOcupadas(svg) {
  return [
    ...svg.matchAll(/<g data-continente="[^"]+" transform="translate\(([\d.-]+),([\d.-]+)\)"><rect x="([\d.-]+)"[^>]*width="([\d.-]+)"/g),
  ].map((m) => {
    const x = Number(m[1]);
    const y = Number(m[2]);
    return [x + Number(m[3]) - 3, y - 16, x + Number(m[3]) + Number(m[4]), y + 16];
  });
}

const dentroDe = (x, y, anillo) => {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
};

export const enTierra = (x, y, tierra) => tierra.some((a) => dentroDe(x, y, a));

/** ¿El segmento cruza o está dentro de la caja? (recorte de Liang–Barsky) */
function tocaCaja([ax, ay], [bx, by], [x0, y0, x1, y1]) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  for (const [p, q] of [
    [-dx, ax - x0],
    [dx, x1 - ax],
    [-dy, ay - y0],
    [dy, y1 - ay],
  ]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

/** ¿La caja pisa tierra? (la costa la atraviesa o la caja entera está dentro) */
export function cortaAnillos(caja, tierra) {
  for (const a of tierra)
    for (let i = 0; i < a.length; i++) if (tocaCaja(a[i], a[(i + 1) % a.length], caja)) return true;
  return enTierra((caja[0] + caja[2]) / 2, (caja[1] + caja[3]) / 2, tierra);
}
