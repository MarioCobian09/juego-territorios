# ADR-0013: Misiones secretas de diseño propio, parametrizadas por mapa

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-REG-003, SPEC-MAP-001, SPEC-MAP-002 |

## Contexto
El grupo quiere el modo de objetivos secretos. Las misiones oficiales dependen de los continentes de un tablero concreto; nosotros tendremos varios mapas (mundo, Europa, …) y una división territorial propia (ADR-0010).

## Decisión
- Las misiones son **tipos genéricos** (`conquer-continents`, `occupy-territories`, `occupy-fortified`, `eliminate-player`) con parámetros.
- Cada mapa define su lista en su JSON. Las de "eliminar" las genera el servidor según los jugadores presentes.
- Se adopta la regla 2016 de que la eliminación del objetivo por un tercero cumple la misión.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Copiar las 13 misiones oficiales | Familiar | No encajan con mapas propios; es contenido ajeno |
| Misiones escritas en código por mapa | Flexible | Cada mapa nuevo requeriría programar |

## Consecuencias
- **Positivas:** cualquier mapa nuevo trae sus misiones sin tocar código; el progreso se calcula de forma genérica.
- **Negativas:** el equilibrio de las misiones hay que ajustarlo jugando.
