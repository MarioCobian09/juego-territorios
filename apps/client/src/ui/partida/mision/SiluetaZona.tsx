import type { SiluetaCarta } from "../cartas/siluetasCartas";

/** Silueta de un grupo de territorios (una zona), encuadrada y del color dado. */
export function SiluetaZona({
  territorios,
  siluetas,
  color,
}: {
  territorios: readonly string[];
  siluetas: Map<string, SiluetaCarta>;
  color: string;
}) {
  const s = territorios.flatMap((t) => siluetas.get(t) ?? []);
  if (s.length === 0) return <svg className="mision-silueta" aria-hidden="true" />;
  const x0 = Math.min(...s.map((x) => x.caja[0]));
  const y0 = Math.min(...s.map((x) => x.caja[1]));
  const x1 = Math.max(...s.map((x) => x.caja[0] + x.caja[2]));
  const y1 = Math.max(...s.map((x) => x.caja[1] + x.caja[3]));
  const m = Math.max(x1 - x0, y1 - y0) * 0.04;
  return (
    <svg
      className="mision-silueta"
      viewBox={`${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`}
      aria-hidden="true"
      focusable="false"
    >
      {s.map((x, i) => (
        <path
          key={i}
          d={x.d}
          fill={color}
          stroke="rgb(0 0 0 / 0.55)"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
