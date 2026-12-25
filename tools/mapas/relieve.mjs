// El terreno de los mapas: montañas levantadas sobre las sierras, erosionadas por lluvia simulada e
// iluminadas por un solo sol (ADR-0045). El resultado es una imagen translúcida en blanco y negro, así
// que se ve el color de quien tiene cada territorio.
import fs from "node:fs";
import { geoNaturalEarth1 } from "d3-geo";
import { CORDILLERAS, REGIONALES } from "./cordilleras.mjs";
import { territorios } from "./svg.mjs";

/** Celdas de la rejilla por unidad del mapa. */
const FINURA = 2;
/** Ancho de la imagen que se guarda (px por unidad del mapa). */
const NITIDEZ = 1.75;
/** Hacia el sol: x (este), y (sur), z (arriba). El mismo que ilumina las bases (base3d.ts). */
const SOL = [-0.7, -0.38, 0.62];
/** Desde este ancho (unidades del mapa) una sierra se afina. */
const ANCHO_SIERRA = 17;
/**
 * El mapa antiguo de Reinos (ADR-0047): sombras de tinta sepia, luces de papel y más lomas, que en los
 * llanos del este es lo único que hay.
 */
const NEUTRO = { sombra: [0, 0, 0], sol: [255, 255, 255], oscuro: [0.28, 0.18], claro: 0.13, lomas: 7 };
const TINTA = { sombra: [70, 36, 8], sol: [255, 247, 216], oscuro: [0.36, 0.22], claro: 0.4, lomas: 13 };
const INVENTADOS = new Set(["archipielago", "corona", "pangea"]);

/** Ruido suave y repetible en [0, 1]. */
function ruido(semilla) {
  const azar = (i, j) => {
    let h = (i * 374761393 + j * 668265263 + semilla * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const curva = (t) => t * t * (3 - 2 * t);
  return (x, y, escala) => {
    const gx = x / escala;
    const gy = y / escala;
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const u = curva(gx - i);
    const v = curva(gy - j);
    const a = azar(i, j) + (azar(i + 1, j) - azar(i, j)) * u;
    const b = azar(i, j + 1) + (azar(i + 1, j + 1) - azar(i, j + 1)) * u;
    return a + (b - a) * v;
  };
}

/** Ruido de gradiente por octavas, giradas para que no se note la rejilla. */
function ruidoFino(semilla) {
  const r = ruido(semilla);
  const direcciones = Array.from({ length: 256 }, (_, k) => {
    const a = r(k * 3.7, k * 1.3, 1) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  });
  const orden = Array.from({ length: 256 }, (_, k) => k);
  for (let k = 255; k > 0; k--) {
    const q = Math.floor(r(k, 7, 1) * (k + 1)) % 256;
    [orden[k], orden[q]] = [orden[q], orden[k]];
  }
  const curva = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const punto = (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const g = (a, b) => {
      const d = direcciones[orden[(orden[(i + a) & 255] + j + b) & 255]];
      return d[0] * (u - a) + d[1] * (v - b);
    };
    const p = g(0, 0) + (g(1, 0) - g(0, 0)) * curva(u);
    const q = g(0, 1) + (g(1, 1) - g(0, 1)) * curva(u);
    return (p + (q - p) * curva(v)) * 1.5;
  };
  const octavas = (x0, y0, escala, n, f) => {
    let x = x0 / escala;
    let y = y0 / escala;
    let suma = 0;
    let peso = 1;
    let total = 0;
    for (let k = 0; k < n; k++) {
      suma += peso * f(punto(x, y));
      total += peso;
      peso *= 0.45;
      [x, y] = [(x * 0.8 - y * 0.6) * 2.03 + 17.3, (x * 0.6 + y * 0.8) * 2.03 + 9.1];
    }
    return suma / total;
  };
  return {
    /** Ondulación suave en [0, 1]. */
    onda: (x, y, escala, n) => 0.5 + 0.5 * octavas(x, y, escala, n, (v) => v),
    /** Líneas de cumbres: 1 en la cresta, 0 en el valle. */
    cresta: (x, y, escala, n) =>
      octavas(x, y, escala, n, (v) => (1 - Math.min(1, Math.abs(v) * 1.7)) ** 1.5),
  };
}

/** La proyección del mapa, deducida de dónde quedaron sus placas de bono. */
function proyeccion(svg, def) {
  const proj = (def.proyeccion?.() ?? geoNaturalEarth1()).scale(1).translate([0, 0]);
  const pares = [...svg.matchAll(/<g data-continente="([^"]+)" transform="translate\(([\d.-]+),([\d.-]+)\)">/g)]
    .filter((m) => def.bonusBadges[m[1]])
    .map((m) => [proj(def.bonusBadges[m[1]]), [Number(m[2]), Number(m[3])]]);
  const media = (f) => pares.reduce((a, p) => a + f(p), 0) / pares.length;
  const px = media((p) => p[0][0]);
  const py = media((p) => p[0][1]);
  const x = media((p) => p[1][0]);
  const y = media((p) => p[1][1]);
  const k =
    pares.reduce((a, [p, q]) => a + (p[0] - px) * (q[0] - x) + (p[1] - py) * (q[1] - y), 0) /
    pares.reduce((a, [p]) => a + (p[0] - px) ** 2 + (p[1] - py) ** 2, 0);
  return (lonlat) => {
    const p = proj(lonlat);
    return p ? [x + (p[0] - px) * k, y + (p[1] - py) * k] : null;
  };
}

/** Sierras en coordenadas del dibujo: las de verdad, o unas inventadas entre territorios. */
function sierras(svg, def, mapa, tierra, semilla) {
  if (!INVENTADOS.has(mapa)) {
    const P = proyeccion(svg, def);
    return (REGIONALES[mapa] ?? CORDILLERAS).map((c) => {
      const linea = c.linea.map(P).filter(Boolean);
      const [ax, ay] = P(c.linea[0]);
      const [bx, by] = P([c.linea[0][0], c.linea[0][1] + c.ancho]);
      return { alto: c.alto, ancho: Math.max(7, Math.hypot(bx - ax, by - ay) * 1.15), linea };
    });
  }
  const r = ruido(semilla + 7);
  const centros = territorios(svg).map((t) => {
    const a = t.anillos.reduce((m, n) => (n.length > m.length ? n : m));
    return [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length];
  });
  return centros
    .filter((_, i) => i % 4 === 0)
    .map(([x, y], i) => {
      const giro = r(i, 0, 1) * Math.PI;
      const largo = 45 + r(i, 1, 1) * 55;
      const dx = (Math.cos(giro) * largo) / 2;
      const dy = (Math.sin(giro) * largo) / 2;
      return {
        alto: 0.55 + r(i, 2, 1) * 0.45,
        ancho: 17,
        linea: [[x - dx, y - dy], [x + dy * 0.25, y - dx * 0.25], [x + dx, y + dy]],
      };
    })
}

const distancia = (x, y, [ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

/** Gotas de lluvia que bajan por la pendiente, arrancan tierra y la dejan en los valles. */
function erosionar(h, nx, ny, semilla, gotas) {
  let azar = semilla;
  const al = () => {
    azar = (azar * 1664525 + 1013904223) >>> 0;
    return azar / 4294967296;
  };
  for (let g = 0; g < gotas; g++) {
    let x = al() * (nx - 3) + 1;
    let y = al() * (ny - 3) + 1;
    if (h[Math.floor(y) * nx + Math.floor(x)] < 0.6) continue; // en el llano no hay nada que tallar
    let dx = 0;
    let dy = 0;
    let velocidad = 1;
    let agua = 1;
    let tierra = 0;
    for (let paso = 0; paso < 60; paso++) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const u = x - i;
      const v = y - j;
      const c = j * nx + i;
      const [a, b, d, e] = [h[c], h[c + 1], h[c + nx], h[c + nx + 1]];
      dx = dx * 0.15 - ((b - a) * (1 - v) + (e - d) * v) * 0.85;
      dy = dy * 0.15 - ((d - a) * (1 - u) + (e - b) * u) * 0.85;
      const largo = Math.hypot(dx, dy);
      if (largo < 1e-6) break;
      dx /= largo;
      dy /= largo;
      const alto = a * (1 - u) * (1 - v) + b * u * (1 - v) + d * (1 - u) * v + e * u * v;
      x += dx;
      y += dy;
      if (x < 1 || y < 1 || x >= nx - 2 || y >= ny - 2) break;
      const i2 = Math.floor(x);
      const j2 = Math.floor(y);
      const u2 = x - i2;
      const v2 = y - j2;
      const c2 = j2 * nx + i2;
      const salto =
        h[c2] * (1 - u2) * (1 - v2) +
        h[c2 + 1] * u2 * (1 - v2) +
        h[c2 + nx] * (1 - u2) * v2 +
        h[c2 + nx + 1] * u2 * v2 -
        alto;
      const cabe = Math.max(-salto, 0.01) * velocidad * agua * 4;
      const dejar =
        salto > 0
          ? Math.min(salto, tierra)
          : tierra > cabe
            ? (tierra - cabe) * 0.3
            : -Math.min((cabe - tierra) * 0.3, -salto);
      tierra -= dejar;
      h[c] += dejar * (1 - u) * (1 - v);
      h[c + 1] += dejar * u * (1 - v);
      h[c + nx] += dejar * (1 - u) * v;
      h[c + nx + 1] += dejar * u * v;
      velocidad = Math.sqrt(Math.max(0, velocidad * velocidad - salto * 4));
      agua *= 0.98;
    }
  }
}

function suavizar(h, nx, ny, veces) {
  for (let n = 0; n < veces; n++) {
    const b = Float32Array.from(h);
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const c = j * nx + i;
        h[c] =
          (b[c] * 4 +
            (b[c - 1] + b[c + 1] + b[c - nx] + b[c + nx]) * 2 +
            b[c - nx - 1] +
            b[c - nx + 1] +
            b[c + nx - 1] +
            b[c + nx + 1]) /
          16;
      }
  }
}

/** Altura del terreno en cada celda. */
function alturas(svg, def, mapa, nx, ny, altoLomas) {
  const semilla = [...mapa].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973;
  const { onda, cresta } = ruidoFino(semilla);
  const h = new Float32Array(nx * ny);
  // Lomas bajas y sueltas para el resto de la tierra.
  const lomas = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = i / FINURA;
      const y = j / FINURA;
      const alto = onda(x, y, 95, 2) - 0.5;
      if (alto > 0) lomas[j * nx + i] = altoLomas * alto * cresta(x + 900, y, 60, 2);
    }
  for (const s of sierras(svg, def, mapa, territorios(svg).flatMap((t) => t.anillos), semilla)) {
    // En los mapas regionales una sierra real ocuparía medio mapa: se afina y se dibuja con
    // montañas más grandes, para que siga siendo una cordillera con llanos a los lados.
    if (s.ancho > ANCHO_SIERRA) s.ancho = ANCHO_SIERRA + (s.ancho - ANCHO_SIERRA) * 0.22;
    const grano = Math.max(1, Math.min(1.7, s.ancho / 13));
    const xs = s.linea.map((p) => p[0]);
    const ys = s.linea.map((p) => p[1]);
    const radio = s.ancho * 2.4;
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - radio) * FINURA));
    const i1 = Math.min(nx - 1, Math.ceil((Math.max(...xs) + radio) * FINURA));
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - radio) * FINURA));
    const j1 = Math.min(ny - 1, Math.ceil((Math.max(...ys) + radio) * FINURA));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i / FINURA;
        const y = j / FINURA;
        // El ruido tuerce la sierra para que no parezca un tubo.
        const tx = x + (onda(x, y, 34, 2) - 0.5) * s.ancho * 2.4;
        const ty = y + (onda(y + 500, x, 34, 2) - 0.5) * s.ancho * 2.4;
        let d = Infinity;
        for (let n = 0; n + 1 < s.linea.length; n++)
          d = Math.min(d, distancia(tx, ty, s.linea[n], s.linea[n + 1]));
        const falda = Math.exp(-((d / (s.ancho * 0.95)) ** 2));
        if (falda < 0.01) continue;
        const cumbres = cresta(x + (onda(x, y, 18 * grano, 2) - 0.5) * 14 * grano, y, 30 * grano, 3);
        const c = j * nx + i;
        h[c] = Math.max(h[c], s.alto * falda * (0.25 + 0.95 * cumbres) * 15 * grano);
      }
  }
  for (let c = 0; c < h.length; c++) h[c] += lomas[c];
  erosionar(h, nx, ny, semilla, Math.round((nx * ny) / 12));
  suavizar(h, nx, ny, 3);
  return h;
}

/** Luces y sombras del terreno: RGBA con el color del sol o el de la sombra, translúcidos. */
function iluminar(h, nx, ny, tono) {
  const largo = Math.hypot(...SOL);
  const [sx, sy, sz] = SOL.map((v) => v / largo);
  const paso = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const rgba = Buffer.alloc(nx * ny * 4);
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i;
      const dx = h[c + 1] - h[c - 1];
      const dy = h[c + nx] - h[c - nx];
      const luz = (-dx * sx - dy * sy + sz) / Math.hypot(dx, dy, 1) - sz;
      if (luz < 0) {
        const [suave, hondo] = tono.oscuro;
        rgba.set(tono.sombra, c * 4);
        rgba[c * 4 + 3] = 255 * (suave * paso(0.05, 0.22, -luz) + hondo * paso(0.25, 0.5, -luz));
      } else {
        rgba.set(tono.sol, c * 4);
        rgba[c * 4 + 3] = 255 * tono.claro * paso(0.07, 0.32, luz);
      }
    }
  return rgba;
}

/**
 * Pinta el terreno del mapa y lo guarda en `archivo` (WebP), recortado a la tierra. La imagen la
 * codifica Chrome: es la única herramienta de imagen que ya usa el proyecto. Con `tinta`, la versión
 * del mapa antiguo.
 */
export async function pintarRelieve(svg, def, mapa, archivo, tinta = false) {
  const [, , W, H] = /viewBox="([^"]+)"/.exec(svg)[1].split(" ").map(Number);
  const nx = Math.round(W * FINURA);
  const ny = Math.round(H * FINURA);
  const tono = tinta ? TINTA : NEUTRO;
  const rgba = iluminar(alturas(svg, def, mapa, nx, ny, tono.lomas), nx, ny, tono);
  const { chromium } = await import("playwright-core");
  const navegador = await chromium.launch({ channel: "chrome" });
  try {
    const pagina = await navegador.newPage();
    const url = await pagina.evaluate(
      async ({ datos, nx, ny, W, H, k, tierra }) => {
        const bytes = await (await fetch(`data:application/octet-stream;base64,${datos}`)).arrayBuffer();
        const grande = new OffscreenCanvas(nx, ny);
        grande
          .getContext("2d")
          .putImageData(new ImageData(new Uint8ClampedArray(bytes), nx, ny), 0, 0);
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.round(W * k);
        lienzo.height = Math.round(H * k);
        const g = lienzo.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(grande, 0, 0, lienzo.width, lienzo.height);
        g.globalCompositeOperation = "destination-in";
        g.setTransform(k, 0, 0, k, 0, 0);
        g.fill(new Path2D(tierra));
        return lienzo.toDataURL("image/webp", 0.75);
      },
      {
        datos: rgba.toString("base64"),
        nx,
        ny,
        W,
        H,
        k: NITIDEZ,
        tierra: territorios(svg)
          .map((t) => t.d)
          .join(""),
      },
    );
    fs.writeFileSync(archivo, Buffer.from(url.split(",")[1], "base64"));
  } finally {
    await navegador.close();
  }
}
