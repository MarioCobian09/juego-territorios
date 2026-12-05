# SPEC-MAP-001: Formato y validación de mapas

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | ADR-0006, ADR-0010, SPEC-REG-001 |

## 1. Propósito

Poder agregar mapas nuevos **sin tocar código**: solo un SVG (el dibujo) y un JSON (los datos).

## 2. Archivos por mapa

```
tools/mapas/<id>.def.mjs              definición del mapa (países → territorios, anclas)  ← se edita esto
assets/mapas/<id>.svg                 tablero generado (o dibujado a mano, si es de fantasía)
assets/mapas/<id>.datos.json          nombres, anclas, continentes y conexiones (generado)
packages/shared/maps/<id>.json        datos de juego: territorios, adyacencias, continentes, misiones
apps/client/public/maps/<id>.svg      SVG optimizado que se sirve (generado con SVGO)
```

### 2.1 Convenciones del SVG
Capas en este orden, de fondo a frente (estilo de [ADR-0019](../decisiones/0019-estilo-tablero-animado.md)):

| Grupo | Contenido | Dinámico en partida |
|---|---|---|
| `#mar` | Degradado y retícula hexagonal; se extiende más allá del `viewBox` | No |
| `#olas` | `<use href="#ola">` con `data-f` (desfase 0–1 para animar) | Solo se anima |
| `#oceanos` | Nombres de océanos | No |
| `#rutas` | `<path data-ruta="a\|b">` de cada conexión marítima | Solo se anima |
| `#costa` | Silueta de cada continente con brillo y sombra | No |
| `#tierra > #territorios` | Un `<path id="<territoryId>" class="territorio" data-continente>` por territorio | **Sí**: color del dueño, resaltados |
| `#tierra > #continentes` | Contorno de cada continente (`id="silueta-<continente>"`) | No |
| `#capa-seleccion` | (la agrega la vista) Contorno blanco del territorio seleccionado | Sí |
| `#nombres` | `<text data-territorio>` con el nombre | Se muestra u oculta |
| `#bonos` | Placa de bono de cada continente | No |

- El `viewBox` define las coordenadas que usan el JSON y las anclas.
- El cliente agrega encima sus capas de fichas, flechas y efectos.

### 2.2 Generación desde datos geográficos
Los mapas con geografía real se generan ([ADR-0018](../decisiones/0018-mapas-generados-desde-natural-earth.md)):

```
cd tools/mapas
npm install          # una vez
npm run mundo        # → assets/mapas/mundo.svg y mundo.datos.json
npm run vista        # vista previa animada en http://localhost:5180/
```

En `<id>.def.mjs` cada territorio se define como una lista de países de Natural Earth, cada uno completo, recortado (`box`) o con una caja restada (`minus`). Ahí también van las anclas de rutas marítimas (`sea`, con `wrap` si cruzan el borde del mapa), los ajustes de etiquetas, las placas de bono y los nombres de océanos.

## 3. Esquema JSON

```ts
interface MapDefinition {
  id: string;                         // "archipielago"
  name: string;                       // "Archipiélago"
  version: number;
  players: { min: number; max: number };
  viewBox: [number, number, number, number];
  territories: {
    id: string;                       // coincide con el id del <path> en el SVG
    name: string;
    continent: string;
    labelPos: [number, number];       // dónde se dibuja la insignia de ejércitos
    cardSymbol?: "infantry" | "cavalry" | "artillery";
  }[];
  adjacency: [string, string, { sea?: boolean }?][];  // cada par se declara una sola vez
  continents: { id: string; name: string; bonus: number; color?: string }[];
  continentLabel?: string;                            // "Continente" por defecto; "Región" en Europa
  initialArmies?: Record<number, number>;             // reemplaza SPEC-REG-001 §3.3
  missions: MissionDefinition[];                      // SPEC-REG-003 §3.2
  defaultOccupyMission: { count: number };            // reemplazo de "eliminar" (SPEC-REG-003 §3.3)
  camera: { initialZoom: number; maxZoom: number; overviewBox?: [number, number, number, number] };
  thumbnail: string;                                  // miniatura para el lobby
}

type MissionDefinition =
  | { id: string; type: "conquer-continents"; continents: string[]; plusAny?: number }
  | { id: string; type: "occupy-territories"; count: number }
  | { id: string; type: "occupy-fortified"; count: number; minArmies: number };
// Las misiones "eliminate-player" no van en el mapa: el servidor las genera según los jugadores de la partida.
```

### 3.2 Misiones
Cada mapa define sus propias misiones, porque dependen de sus continentes. El catálogo (SPEC-MAP-002) exige un mínimo por mapa.

### 3.1 Ejércitos iniciales por mapa
Si el mapa tiene muchos menos (o muchos más) territorios que 42, debe definir `initialArmies` para mantener las partidas equilibradas.

## 4. Validación automática (`pnpm validate:maps`)

1. Los IDs de territorio son únicos y existen como `<path>` en el SVG, y viceversa.
2. Ningún territorio es adyacente a sí mismo y no hay pares duplicados.
3. El grafo de adyacencia es **conexo** (se puede llegar a cualquier territorio desde cualquier otro).
4. Cada territorio pertenece a exactamente un continente existente, y no hay continentes vacíos.
5. `bonus > 0` en todos los continentes.
6. `territories.length ≥ players.max * 3`, para que el reparto inicial tenga sentido.
7. Las misiones solo hacen referencia a continentes existentes, y sus `count` no superan el número de territorios.

## 5. Mapas planificados
Ver el catálogo y el orden de producción en [SPEC-MAP-002](catalogo-mapas.md).

## 6. Criterios de aceptación
- [ ] CA-1: Agregar un mapa nuevo solo requiere el SVG y el JSON; no hay que cambiar código.
- [x] CA-2: Un mapa con una adyacencia hacia un territorio inexistente hace fallar `validate:maps` con un mensaje claro.
- [x] CA-3: Un mapa con una isla sin conexión hace fallar la validación.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | Campos `missions`, `defaultOccupyMission`, `camera`, `thumbnail` y `continentLabel`; el catálogo pasa a SPEC-MAP-002. |
| 2026-12-05 | §2: archivos generados y capas del SVG del estilo «tablero animado»; §2.2: generación desde Natural Earth (ADR-0018, ADR-0019). |
| 2026-12-05 | §2.1: sin `#textura`; capas `#montanas` y `#capa-seleccion`; geometría por partición en raster (ADR-0022). |
| 2026-12-05 | Sin `#montanas`; recortes con polígonos a mano (`poly`, `minusPoly`) (ADR-0024). |
| 2026-12-05 | Opción `escala` en una fuente: agranda una isla alrededor del centro de su caja. |
| 2026-12-05 | **Aceptada** para la Fase 0. `packages/shared/maps/<id>.json` se exporta de `assets/mapas/<id>.datos.json` + `maps/fuentes/<id>.juego.json` (misiones y ajustes de juego). |
| 2026-12-05 | Cierre de la Fase 0: CA-2 y CA-3 en verde (`validate:maps` y pruebas del validador). CA-1 se comprobará al agregar el siguiente mapa. |
