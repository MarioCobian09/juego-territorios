/** Puntos de cada cara, en una rejilla de 3×3. */
const PUNTOS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};
/** Giro del cubo que deja cada cara al frente. */
const GIRO: Record<number, [number, number]> = {
  1: [0, 0],
  2: [0, -90],
  3: [-90, 0],
  4: [90, 0],
  5: [0, 90],
  6: [0, 180],
};

/** Un dado de hueso que rueda y cae en `n`; `acierta` lo enciende al parar. */
export function Dado({ n, i, acierta }: { n: number; i: number; acierta: boolean }) {
  const [x, y] = GIRO[n] ?? [0, 0];
  return (
    <span
      className={`rn-dado${acierta ? " acierta" : ""}`}
      role="img"
      aria-label={String(n)}
      style={{ "--x": `${x}deg`, "--y": `${y}deg`, "--i": i } as React.CSSProperties}
    >
      <span className="rn-cubo">
        {[1, 2, 3, 4, 5, 6].map((c) => (
          <span key={c} className={`rn-cara c${c}`}>
            {Array.from({ length: 9 }, (_, k) => (
              <i key={k} className={PUNTOS[c]?.includes(k) ? "p" : ""} />
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}
