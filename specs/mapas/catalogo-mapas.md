# SPEC-MAP-002: Catálogo de mapas

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-MAP-001, SPEC-REG-003, ADR-0006, ADR-0010, ADR-0015 |

## 1. Propósito
Definir qué mapas tendrá el juego, en qué orden se hacen y qué reglas de diseño deben cumplir. El primero es el **mapa mundial**; después vienen los mapas regionales (Europa, etc.).

## 2. Orden de producción

| # | ID | Nombre | Territorios | Jugadores | Fase | Notas |
|---|---|---|---|---|---|---|
| 0 | `prueba` | Mapa de prueba | 9–12 | 2–4 | 0 | Solo para pruebas del motor; sin arte; no se ofrece en el lobby |
| 1 | `mundo` | El Mundo | 45 | 2–6 | 1 | **Primer mapa jugable**; geografía real con división propia. Diseño: [SPEC-MAP-003](mundo.md) |
| 1b | `clasico` | El Mundo Clásico | 43 | 2–6 | 1 | Variante de 6 continentes con las regiones tradicionales (Ontario, Urales, Siberia…), sin copiar el tablero oficial (ADR-0021, ADR-0023). Diseño: [SPEC-MAP-004](clasico.md) |
| 2 | `europa` | Europa | 39 | 2–6 | 4 | 8 regiones (Iberia, Balcanes, Países Nórdicos…). Diseño: [SPEC-MAP-006](europa.md) |
| 2b | `mexico` | México | 32 | 2–6 | 4 | Los 32 estados en 6 regiones. Diseño: [SPEC-MAP-005](mexico.md) |
| 3 | por definir | América / Asia / Fantasía | — | — | 4+ | Según lo pida el grupo |

## 3. Reglas de diseño de un mapa

### 3.1 Identidad propia (ADR-0010)
- Se puede usar **geografía real** y **nombres geográficos reales** (países, regiones, mares).
- La **división en territorios, las fronteras jugables, las rutas marítimas y los bonos son de diseño propio**. No se copia el tablero oficial de 42 territorios. Excepción acotada: `clasico` usa las regiones tradicionales que el grupo reconoce, sin ser una copia uno a uno (ADR-0023).
- El arte (estilo, paleta, texturas, iconos) es original.

### 3.2 Equilibrio
- **Bono de un continente:** entre `T/2` y `(T+E)/2`, donde T es el número de territorios y E el de **entradas** (territorios con vecinos de otro continente). Es el punto de partida; después se calibra con simulaciones y partidas de prueba. Un continente fácil de defender (pocas entradas) vale menos por territorio que uno abierto.
- Ningún continente puede tener más de ~30 % de los territorios.
- Cada continente tiene al menos 2 entradas (territorios con vecinos de otro continente).
- El grafo debe ser conexo y sin "callejones" de más de 3 territorios en fila.

### 3.3 Contenido obligatorio de cada mapa
1. SVG con un `<path>` por territorio (SPEC-MAP-001 §2.1).
2. JSON con territorios, adyacencias, continentes y bonos.
3. **Misiones** para el modo Objetivos secretos (SPEC-MAP-001 §3.2), con al menos 8 misiones (sin contar las de eliminar).
4. Tabla de ejércitos iniciales si el número de territorios se aleja de 42 (más o menos 4).
5. Configuración de cámara: zoom inicial y máximo, y la caja de la vista general.
6. Miniatura (PNG) para el selector del lobby.

## 4. Mapa `mundo`
**45 territorios en 7 continentes** (América del Norte, Mesoamérica y Caribe, América del Sur, Europa, África, Asia y Oceanía), con bonos de 2 a 7. El diseño completo (territorios, conexiones, bonos y misiones) está en [SPEC-MAP-003](mundo.md).

## 5. Selección en el lobby
- Tarjeta por mapa con miniatura, número de territorios, rango de jugadores y duración estimada.
- Los modos incompatibles con el mapa o con el número de jugadores aparecen deshabilitados.

## 6. Criterios de aceptación
- [ ] CA-1: Cada mapa del catálogo (salvo `prueba`) pasa `validate:maps` y tiene al menos 8 misiones.
- [ ] CA-2: En `mundo`, ningún continente supera el 30 % de los territorios.
- [ ] CA-3: Agregar `europa` no requiere cambios de código (solo SVG, JSON y miniatura).

## 7. Preguntas abiertas
- [x] Estilo visual del mapa: «tablero animado», común a todos los mapas (ADR-0019).

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | `mundo` definido en SPEC-MAP-003 (45 territorios); criterio de bonos expresado como rango. |
| 2026-12-05 | Estilo visual común a todos los mapas: «tablero animado» (ADR-0019). |
| 2026-12-15 | `europa` y `mexico` en el catálogo, cada uno con 8 misiones. |
