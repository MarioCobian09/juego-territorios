# ADR-0007: Dados con PRNG del servidor y semilla secreta

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-REG-001, SPEC-ARQ-001 |

## Contexto
Se necesitan dados justos e impredecibles, y además poder repetir una partida exactamente (para repeticiones y para depurar errores).

## Decisión
- Al crear la partida, el servidor genera una **semilla** con `crypto.randomBytes`.
- Los dados y el barajado de cartas usan un **PRNG determinista** (por ejemplo, `xoshiro128**` o `sfc32`) inicializado con esa semilla.
- La semilla y el estado del PRNG **nunca se envían a los clientes** durante la partida. Se pueden revelar al terminarla, para las repeticiones.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| `Math.random()` | Trivial | No se puede reproducir; no es criptográfico |
| `crypto.randomInt` en cada tirada | Máxima imprevisibilidad | Las repeticiones exigirían guardar cada resultado (posible, pero menos elegante) |
| Azar calculado en el cliente | — | Trampas (ver ADR-0002) |

## Consecuencias
- **Positivas:** repeticiones exactas (semilla + acciones); pruebas con semillas fijas; justo durante la partida.
- **Negativas:** el estado del PRNG debe guardarse con cada copia del estado para que la recuperación sea exacta.
