# ADR-0005: Motor de reglas como funciones puras en `packages/shared`

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-REG-001, SPEC-REG-002, SPEC-ARQ-001 |

## Contexto
Las reglas son la parte más delicada y la que más hay que probar. Si se mezclan con la red, la base de datos o el render, se vuelven difíciles de probar y de reutilizar.

## Decisión
El motor es una **función pura**:

```ts
applyAction(state: GameState, playerId: PlayerId, action: Action, rng: Rng)
  : { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: ErrorCode }
```

- No modifica la entrada; devuelve un estado nuevo.
- El azar llega como parámetro (`rng`) y el tiempo también, cuando hace falta.
- No usa E/S, `Math.random` ni `Date.now`.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Lógica dentro de la `GameRoom` de Colyseus | Menos capas | Imposible de reutilizar en el cliente; difícil de probar |
| Clases con estado mutable | Familiar | Las repeticiones y las pruebas son más difíciles; errores por modificaciones compartidas |

## Consecuencias
- **Positivas:** pruebas rápidas y deterministas; el cliente reutiliza la validación; las repeticiones salen gratis; en el futuro un bot puede simular jugadas con el mismo motor.
- **Negativas:** copiar el estado en cada acción (insignificante en un tablero de ~45 territorios; si hiciera falta se podría usar Immer).
