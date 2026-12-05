# ADR-0011: Vitest para reglas, Playwright de punta a punta

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | Todas (criterios de aceptación) |

## Contexto
En el desarrollo guiado por specs, cada criterio de aceptación (CA) debe poder verificarse. Las reglas tienen muchos casos borde (empates, eliminaciones, canjes obligatorios).

## Decisión
- **Vitest** para el motor de reglas (`packages/shared`). Cada CA de SPEC-REG-* tiene al menos una prueba, con el ID en el nombre: `it("SPEC-REG-001 CA-3: el empate lo gana el defensor", …)`.
- **Pruebas de integración del servidor** con el cliente de Colyseus en Node: varios clientes simulados juegan una partida completa.
- **Playwright** para los recorridos críticos en un navegador real: crear sala → unirse → jugar un turno → espectador.
- Las pruebas del motor usan **semillas fijas** (ADR-0007) para que sean deterministas.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Jest | Muy conocido | Más lento y con más configuración con ESM y TypeScript que Vitest |
| Solo pruebas manuales | Rápido al principio | Los errores en las reglas reaparecen sin que nadie lo note |
| Cypress | Buena experiencia de uso | Probar varias pestañas o usuarios a la vez es más incómodo que con Playwright |

## Consecuencias
- **Positivas:** la trazabilidad spec → prueba se ve en el nombre de cada prueba; se puede refactorizar con confianza.
- **Negativas:** hay que escribir las pruebas junto con cada regla (es parte de la definición de "terminado").
