# ADR-0022: Estilo minimalista y geometría por partición en raster

| Campo | Valor |
|---|---|
| Estado | Aceptada (revisada por ADR-0024) |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-001 §2.1 y §2.2, SPEC-MAP-003, SPEC-MAP-004 |
| Revisa | ADR-0019 (estilo) y ADR-0018 (proceso de generación) |

## Contexto
El grupo pidió varios cambios sobre el estilo «tablero animado» (ADR-0019):
- un estilo más minimalista, sin sombreados ni bordes exageradamente detallados;
- fronteras un poco más gruesas;
- montañas simples;
- menos islas y esquinas algo redondeadas;
- islas y penínsulas delgadas (Baja California, Centroamérica) un poco más gruesas;
- quitar la línea doble que aparecía en Australia.

Los arreglos vectoriales ajustaban cada territorio por separado y producían, en cadena:
- cuñas y fronteras dobles;
- estrechos cerrados (Gibraltar, Bab el-Mandeb);
- contactos falsos entre territorios.

## Decisión
**Estilo (reemplaza las filas de territorios, bordes y textura de ADR-0019):**
- Territorios de color plano, sin relieve, sin textura y sin sombra.
- Bordes oscuros de 1.8 px entre territorios y de 3 px alrededor de cada continente.
- La selección se marca con un contorno blanco marcado (capa `#capa-seleccion`).
- El cursor solo aclara un poco el territorio, sin efectos en otros lados.
- Montañas como glifos simples (capa `#montanas`) sobre cordilleras reales.
- Se quitan las islas de menos de 100 px², salvo la mayor de cada territorio.

**Geometría:** el generador hace una **partición en raster** a escala ×4:
1. Rasteriza los territorios: cada píxel tiene un solo dueño.
2. Cierra las rendijas.
3. Quita islotes.
4. Engrosa las costas (Voronoi a distancia D).
5. Separa los estrechos entre territorios sin enlace terrestre.
6. Abre los picos.
7. Vectoriza sobre los bordes de los píxeles.
8. Aplica la topología, la simplificación y el suavizado de siempre.

Las fronteras compartidas salen idénticas **por construcción**.

**Pruebas:** 23 pruebas geométricas, entre ellas:
- ancho mínimo de tierra;
- fronteras exactas;
- sin solapes;
- sin contactos falsos;
- sin cuñas;
- sin agua encerrada (salvo el Caspio, el mar Negro y el Báltico).

Corren sobre cada mapa con `MAPA=<id>` (ADR-0020).

## Alternativas descartadas
- **Seguir con los parches vectoriales:** cada arreglo rompía otra cosa.
- **Editar los SVG a mano:** no es reproducible y viola ADR-0018.

## Consecuencias
- **Positivas:**
  - fronteras exactas;
  - grosores controlables con un solo parámetro;
  - generador genérico para cualquier mapa.
- **Negativas:**
  - la generación tarda unos 15 s por mapa;
  - los cortes de caja muy cercanos a una costa pueden requerir mover la caja ±2°. Se hizo con Canadá (60° → 58°), con Siberia (100° → 98°), con Nueva Zembla (entera en Siberia Occidental) y con la Amazonía.
