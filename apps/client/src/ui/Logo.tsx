/**
 * Logo de Bastión: placa azul con borde dorado, almenas de muralla arriba y el nombre. Es un
 * solo dibujo vectorial (se ve igual en pantallas grandes y chicas); lo que cambia entre el
 * inicio (`grande`) y el resto de pantallas es su tamaño y su posición, con una transición.
 */
const ALMENAS = Array.from({ length: 8 }, (_, i) => 35 + i * 38);

export function Logo({ grande }: { grande: boolean }) {
  return (
    <div className={grande ? "marca grande" : "marca"} role="img" aria-label="Bastión">
      <svg viewBox="0 0 360 112" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="logo-texto" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#b9d9f7" />
          </linearGradient>
        </defs>
        <g fill="#f2b933">
          {ALMENAS.map((x) => (
            <rect key={x} x={x} y="14" width="24" height="26" rx="2" />
          ))}
        </g>
        <rect
          x="18"
          y="36"
          width="324"
          height="68"
          rx="8"
          fill="#0a2447"
          stroke="#f2b933"
          strokeWidth="4"
        />
        <rect
          x="26"
          y="44"
          width="308"
          height="52"
          rx="4"
          fill="none"
          stroke="#f2b933"
          strokeOpacity="0.45"
        />
        <text
          x="180"
          y="86"
          textAnchor="middle"
          fontSize="46"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          fill="url(#logo-texto)"
          textLength="256"
          lengthAdjust="spacing"
        >
          BASTIÓN
        </text>
      </svg>
    </div>
  );
}
