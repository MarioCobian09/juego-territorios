# ADR-0008: SQLite al inicio, PostgreSQL al desplegar; Drizzle ORM

| Campo | Valor |
|---|---|
| Estado | Aceptada (matizada por ADR-0027) |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-ARQ-001 §5, SPEC-ARQ-004 |

## Contexto
Hay que guardar las partidas en curso (para sobrevivir a reinicios), el historial y, más adelante, los usuarios. En desarrollo conviene no tener que instalar nada.

## Decisión
- **Drizzle ORM** como capa de acceso a datos (tipado y con migraciones).
- **SQLite** (un archivo local) en desarrollo y al jugar desde la PC propia.
- **PostgreSQL** cuando el juego se despliegue en la nube.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Prisma | Muy popular | Más pesado; su motor de consultas complica algunos despliegues |
| Solo archivos JSON | Cero dependencias | Concurrencia y consultas frágiles |
| PostgreSQL desde el día 1 | Igual que producción | Exige instalar Docker o Postgres para desarrollar |
| Redis | Rápido | No es necesario a esta escala; lo podría usar Colyseus si algún día hay varios procesos |

## Consecuencias
- **Positivas:** se desarrolla sin instalar nada; el cambio a Postgres es de configuración.
- **Negativas:** hay pequeñas diferencias de SQL entre los dos motores. Se evitan funciones específicas de cada uno y se prueba en Postgres antes de desplegar.
