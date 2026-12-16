// Geometría común de los mapas sembrados (siembra.mjs) e inventados (ficticio.mjs).

/** Generador determinista (mulberry32). */
export function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const red = (p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];
export const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
export function centroide(r) {
  let a = 0, x = 0, y = 0;
  r.forEach((p, i) => { const q = r[(i + 1) % r.length], f = p[0] * q[1] - q[0] * p[1]; a += f; x += (p[0] + q[0]) * f; y += (p[1] + q[1]) * f; });
  return [x / (3 * a), y / (3 * a)];
}
export const enAnillo = ([x, y], r) => {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d;
  return d;
};
export const enTierra = (p, m) => m.some((poly) => enAnillo(p, poly[0]) && !poly.slice(1).some((h) => enAnillo(p, h)));

/** Celdas de Voronoi por recorte con mediatrices; cada lado recuerda su vecino. */
export function voronoi(sitios, caja = [-95, -60, 95, 60]) {
  const [cx0, cy0, cx1, cy1] = caja;
  return sitios.map((s, i) => {
    let celda = [[cx0, cy0], [cx1, cy0], [cx1, cy1], [cx0, cy1]].map((p) => ({ p, v: -1 }));
    const orden = sitios.map((q, j) => [dist(s, q), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]);
    for (const [d, j] of orden) {
      if (d / 2 > Math.max(...celda.map((c) => dist(c.p, s)))) break;
      const q = sitios[j], m = [(s[0] + q[0]) / 2, (s[1] + q[1]) / 2], n = [q[0] - s[0], q[1] - s[1]];
      const lado = (p) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1];
      const nueva = [];
      celda.forEach((a, k) => {
        const b = celda[(k + 1) % celda.length], la = lado(a.p), lb = lado(b.p);
        const corte = () => { const t = la / (la - lb); return [a.p[0] + t * (b.p[0] - a.p[0]), a.p[1] + t * (b.p[1] - a.p[1])]; };
        if (la <= 0) { nueva.push(a); if (lb > 0) nueva.push({ p: corte(), v: j }); }
        else if (lb <= 0) nueva.push({ p: corte(), v: a.v });
      });
      celda = nueva;
    }
    return celda;
  });
}

/** Frontera con forma natural: mismo trazo visto desde los dos lados. */
export function quebrar(a, b, fuerza = 0.26, vueltas = 3) {
  const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a];
  const rnd = azar(Math.round(p[0] * 971 + p[1] * 7919 + q[0] * 104729 + q[1] * 1299709));
  let l = [p, q];
  for (let n = 0; n < vueltas; n++) l = l.flatMap((u, i) => {
    const v = l[i + 1];
    if (!v) return [u];
    const k = (rnd() - 0.5) * fuerza;
    return [u, red([(u[0] + v[0]) / 2 - (v[1] - u[1]) * k, (u[1] + v[1]) / 2 + (v[0] - u[0]) * k])];
  });
  return p === a ? l : l.reverse();
}

export const largoEnTierra = (a, b, m) => { const N = 40; let n = 0; for (let i = 0; i <= N; i++) if (enTierra([a[0] + ((b[0] - a[0]) * i) / N, a[1] + ((b[1] - a[1]) * i) / N], m)) n++; return (n / (N + 1)) * dist(a, b); };

/** Bonos de las zonas y dónde va su placa «+N». `aire` es lo que se separa de las insignias, en grados. */
export function bonosYPlacas(celdas, zonas, links, aire = 3.4) {
  const zonaDe = new Map(celdas.map((c) => [c.id, c.zona]));
  const continents = zonas.map((z) => {
    const dentro = celdas.filter((c) => c.zona === z);
    // Bono: crece con el tamaño y con los territorios por los que se puede entrar.
    const puertas = new Set(links.flatMap(([a, b]) => (zonaDe.get(a) === z) !== (zonaDe.get(b) === z) ? [zonaDe.get(a) === z ? a : b] : []));
    return { id: z.id, name: z.nombre, bonus: z.bono ?? Math.max(2, Math.round(dentro.length * 0.35 + puertas.size * 0.45)), color: z.color };
  });
  // Placa «+N»: el hueco más cercano al centro de la zona, mejor en el mar y lejos de las insignias.
  const bonusBadges = {}, puestas = [];
  const todas = celdas.flatMap((c) => c.anillo.flatMap((p) => [p]));
  const [x0, y0, x1, y1] = [Math.min(...todas.map((p) => p[0])), Math.min(...todas.map((p) => p[1])), Math.max(...todas.map((p) => p[0])), Math.max(...todas.map((p) => p[1]))];
  for (const z of zonas) {
    const c = celdas.filter((k) => k.zona === z).reduce((s, k, _, l) => [s[0] + k.sitio[0] / l.length, s[1] + k.sitio[1] / l.length], [0, 0]);
    let mejor = [Infinity];
    for (let x = x0 + aire / 2; x < x1 - aire / 2; x += aire / 4) for (let y = y0 - aire / 3; y < y1 + aire / 3; y += aire / 4) {
      const p = [x, y];
      if (celdas.some((k) => dist(k.sitio, p) < aire) || puestas.some((q) => dist(q, p) < aire * 1.5)) continue;
      // La placa se lee hacia la derecha: se mira también si el texto cae sobre tierra.
      const pisa = [0, 1, 2].filter((d) => celdas.some((k) => enAnillo([x + d * aire * 0.8, y], k.anillo))).length;
      const nota = dist(p, c) + pisa * aire;
      if (nota < mejor[0]) mejor = [nota, p];
    }
    bonusBadges[z.id] = mejor[1]; puestas.push(mejor[1]);
  }
  return { continents, bonusBadges };
}

export const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
