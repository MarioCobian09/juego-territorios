# ADR-0001: TypeScript en todo el proyecto, monorepo con pnpm

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-ARQ-003 |

## Contexto
Las reglas del juego deben ejecutarse igual en el servidor (para decidir) y en el cliente (para guiar al jugador). Duplicarlas en dos lenguajes garantiza que, tarde o temprano, no coincidan.

## Decisión
Usar **TypeScript (modo estricto)** en el cliente, el servidor y el paquete compartido, organizados como **monorepo con pnpm workspaces**.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| JavaScript sin tipos | Menos configuración | Los errores en el estado del juego aparecen tarde; refactorizar da miedo |
| Servidor en Go, Python o C# | Rendimiento o familiaridad | Habría que duplicar las reglas en el cliente |
| Repositorios separados | Independencia | Sincronizar los tipos compartidos se vuelve tedioso |

## Consecuencias
- **Positivas:** un solo motor de reglas; los tipos del protocolo se comparten y un cambio rompe la compilación en ambos lados.
- **Negativas:** configuración inicial del monorepo (tsconfig y workspaces).
