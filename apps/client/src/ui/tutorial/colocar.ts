/** Zona iluminada, en píxeles de pantalla. */
export interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
  redondo?: boolean;
}

/** ¿Lo iluminado sigue donde estaba? (los latidos de una insignia no cuentan como movimiento) */
export function quietas(a: readonly Caja[], b: readonly Caja[]): boolean {
  return (
    a.length === b.length &&
    a.every((c, i) => {
      const d = b[i] as Caja;
      return (
        Math.abs(c.x + c.ancho / 2 - d.x - d.ancho / 2) < 1.5 &&
        Math.abs(c.y + c.alto / 2 - d.y - d.alto / 2) < 1.5 &&
        Math.abs(c.ancho - d.ancho) < 5
      );
    })
  );
}

const MARGEN = 12;

/** Dónde va la explicación: el sitio que menos tapa lo iluminado; si empatan, el más cercano a ello. */
export function colocarGlobo(
  tam: { ancho: number; alto: number },
  cajas: readonly Caja[],
  pantalla: { ancho: number; alto: number },
  /** Lo que tampoco conviene tapar, aunque no se señale. */
  evitar: readonly Caja[] = [],
): { x: number; y: number } {
  const xs = [MARGEN, (pantalla.ancho - tam.ancho) / 2, pantalla.ancho - tam.ancho - MARGEN];
  const ys = [(pantalla.alto - tam.alto) / 2, pantalla.alto - tam.alto - MARGEN, MARGEN];
  if (cajas.length + evitar.length === 0) return { x: xs[1]!, y: ys[0]! };
  const n = Math.max(1, cajas.length);
  const medio = cajas.length === 0 ? 0.5 : 0;
  const cx = pantalla.ancho * medio + cajas.reduce((s, c) => s + c.x + c.ancho / 2, 0) / n;
  const cy = pantalla.alto * medio + cajas.reduce((s, c) => s + c.y + c.alto / 2, 0) / n;
  let mejor = { x: xs[1]!, y: ys[0]!, nota: Infinity };
  for (const x of xs)
    for (const y of ys) {
      let tapa = 0;
      for (const c of [...cajas, ...evitar]) {
        const w = Math.min(x + tam.ancho, c.x + c.ancho) - Math.max(x, c.x);
        const h = Math.min(y + tam.alto, c.y + c.alto) - Math.max(y, c.y);
        if (w > 0 && h > 0) tapa += w * h;
      }
      const lejos = Math.hypot(x + tam.ancho / 2 - cx, y + tam.alto / 2 - cy);
      const nota = tapa * 100 + lejos;
      if (nota < mejor.nota) mejor = { x, y, nota };
    }
  return { x: mejor.x, y: mejor.y };
}
