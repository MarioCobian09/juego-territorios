# Specs: cómo trabajamos

Este proyecto se desarrolla **guiado por specs**. Las specs son la fuente de verdad: el código implementa lo que dicen, y si el código necesita algo distinto, primero se cambia la spec.

## 📖 Orden de lectura

No hace falta leer todo de una vez. Sigue este recorrido; cada paso agrega detalle sobre el anterior.

| # | Documento | Qué te llevas | Tiempo |
|---|---|---|---|
| 1 | [Visión y alcance](producto/vision.md) | Qué estamos haciendo y para quién | 5 min |
| 2 | [Roadmap](producto/roadmap.md) | En qué orden se construye y qué se entrega en cada fase | 5 min |
| 3 | [Reglas base](reglas/reglas-base.md) | Cómo se juega, paso a paso (reglamento 2016); §12 lista lo que adaptamos para jugar en línea | 15 min |
| 4 | [Modos de victoria](reglas/modos-victoria.md) | Conquista mundial, objetivos secretos, cuartel general, límite de rondas | 10 min |
| 5 | [Configuración y presets](reglas/configuracion-partida.md) | Qué se puede ajustar por sala (Recomendado / Oficial 2016) | 5 min |
| 6 | [Asistencia al jugador](experiencia/asistencia.md) | Qué hace el sistema y qué decide el jugador | 10 min |
| 7 | [Interfaz](experiencia/interfaz.md) → [Cámara y zoom](experiencia/camara-zoom.md) → [Animaciones y audio](experiencia/animaciones-audio.md) | Cómo se ve y se siente | 15 min |
| 8 | [Catálogo de mapas](mapas/catalogo-mapas.md) → [Mapa mundial](mapas/mundo.md) → [Formato de mapas](mapas/formato-mapas.md) | Mundo primero, Europa después; los 45 territorios del mundo; cómo se define un mapa | 20 min |
| 9 | [Arquitectura general](arquitectura/arquitectura-general.md) → [Protocolo de red](arquitectura/protocolo-red.md) | Cómo funciona por dentro (técnico) | 20 min |
| 10 | [Estructura del repo](arquitectura/estructura-repo.md) → [Despliegue](arquitectura/despliegue.md) | Dónde va cada cosa y cómo se publica | 10 min |
| 11 | [Decisiones (ADRs)](#decisiones-adrs) | El *porqué* de cada elección; consúltalos cuando dudes de algo | según necesidad |

**Atajos:**
- ¿Solo quieres saber **cómo se juega**? Lee los pasos 1, 3, 4 y 6.
- ¿Vas a **programar**? Lee todo en orden; antes de cada fase, relee sus specs (están listadas en el roadmap).
- ¿Quieres saber **de dónde salen las reglas**? Ve al [resumen del reglamento 2016](referencias/reglamento-2016.md).

## Flujo de trabajo

1. **Idea o cambio** → se crea o edita una spec con la [plantilla](plantillas/spec.md), en estado `Borrador`.
2. **Revisión** → se resuelven las *Preguntas abiertas*. Si hubo que elegir entre alternativas, se registra un ADR en [`decisiones/`](decisiones/) con la [plantilla de ADR](plantillas/adr.md).
3. **Aceptada** → la spec pasa a `Aceptada`. Solo entonces se implementa.
4. **Implementación** → el código y las pruebas citan los IDs (por ejemplo, `// SPEC-REG-001 §5.3`). Cada criterio de aceptación tiene al menos una prueba.
5. **Implementada** → la spec pasa a `Implementada`. Los cambios posteriores se anotan en su *Historial*.

### Estados

| Estado | Significado |
|---|---|
| `Borrador` | En discusión; no se implementa todavía. |
| `Aceptada` | Acordada; lista para implementar. |
| `Implementada` | El código la cumple y tiene pruebas. |
| `Obsoleta` | Reemplazada; se indica por cuál. |

### Specs vs. ADRs

- Una **spec** describe *qué* hace el sistema y *cómo debe comportarse*. Es un documento vivo que se actualiza.
- Un **ADR** registra *una decisión* y *por qué* se tomó, con las alternativas descartadas. Es inmutable: si la decisión cambia, se escribe un ADR nuevo que reemplaza al anterior.

## Índice

### Producto
| ID | Documento | Estado |
|---|---|---|
| SPEC-PRD-001 | [Visión y alcance](producto/vision.md) | Borrador |
| SPEC-PRD-002 | [Roadmap por fases](producto/roadmap.md) | Borrador |

### Reglas
| ID | Documento | Estado |
|---|---|---|
| SPEC-REG-001 | [Reglas base](reglas/reglas-base.md) | Aceptada |
| SPEC-REG-002 | [Configuración y presets](reglas/configuracion-partida.md) | Aceptada |
| SPEC-REG-003 | [Modos de juego y victoria](reglas/modos-victoria.md) | Aceptada |
| SPEC-REG-004 | [Modo «Reinos» (Europa medieval)](reglas/modo-reinos.md) | Implementada |

### Experiencia
| ID | Documento | Estado |
|---|---|---|
| SPEC-UX-001 | [Interfaz y flujo de pantallas](experiencia/interfaz.md) | Aceptada (Fase 1) |
| SPEC-UX-002 | [Animaciones y audio](experiencia/animaciones-audio.md) | Borrador |
| SPEC-UX-003 | [Asistencia al jugador](experiencia/asistencia.md) | Aceptada |
| SPEC-UX-004 | [Cámara, zoom y vista de batalla](experiencia/camara-zoom.md) | Borrador |

### Mapas
| ID | Documento | Estado |
|---|---|---|
| SPEC-MAP-001 | [Formato y validación de mapas](mapas/formato-mapas.md) | Aceptada |
| SPEC-MAP-002 | [Catálogo de mapas](mapas/catalogo-mapas.md) | Borrador |
| SPEC-MAP-003 | [Diseño del mapa `mundo`](mapas/mundo.md) | Borrador |
| SPEC-MAP-004 | [Diseño del mapa `clasico`](mapas/clasico.md) | Borrador |
| SPEC-MAP-005 | [Diseño del mapa `mexico`](mapas/mexico.md) | Aceptada |
| SPEC-MAP-006 | [Diseño del mapa `europa`](mapas/europa.md) | Aceptada |
| SPEC-MAP-007 | [Mapas inventados](mapas/inventados.md) | Aceptada |
| SPEC-MAP-008 | [Mapas `japon`, `norteamerica` y `britanicas`](mapas/japon-norteamerica-britanicas.md) | Aceptada |

### Arquitectura
| ID | Documento | Estado |
|---|---|---|
| SPEC-ARQ-001 | [Arquitectura general](arquitectura/arquitectura-general.md) | Borrador |
| SPEC-ARQ-002 | [Protocolo de red: acciones, eventos y estado](arquitectura/protocolo-red.md) | Aceptada |
| SPEC-ARQ-003 | [Estructura del repositorio y herramientas](arquitectura/estructura-repo.md) | Aceptada |
| SPEC-ARQ-004 | [Despliegue y entornos](arquitectura/despliegue.md) | Borrador |
| SPEC-ARQ-005 | [Arquitectura del cliente](arquitectura/cliente.md) | Aceptada (Fase 1) |

### Planes
| Documento | Contenido |
|---|---|
| [Fase 0: motor de reglas](planes/2026-12-05-fase-0-motor.md) | Tareas, restricciones y decisiones del motor |
| [Fase 0: pendientes](planes/2026-12-05-fase-0-pendientes.md) | Hallazgos que dejó la Fase 0 |
| [Fase 1: cliente y juego local](planes/2026-12-05-fase-1-cliente.md) | 8 tareas del cliente (interfaz táctil, mapa SVG, flujo guiado) |

### Referencias
| Documento | Contenido |
|---|---|
| [Reglamento 2016](referencias/reglamento-2016.md) | Resumen propio de la guía 2016, con sus 4 modos: **única base de reglas** |

### Decisiones (ADRs)
| ADR | Decisión | Estado |
|---|---|---|
| [0001](decisiones/0001-typescript-monorepo.md) | TypeScript en todo el proyecto, monorepo con pnpm | Aceptada |
| [0002](decisiones/0002-servidor-autoritativo.md) | El servidor tiene la autoridad del juego | Aceptada |
| [0003](decisiones/0003-colyseus.md) | Colyseus como servidor de tiempo real | Aceptada |
| [0004](decisiones/0004-react-pixijs.md) | React para la interfaz y PixiJS + GSAP para el tablero | Aceptada |
| [0005](decisiones/0005-motor-reglas-puro.md) | Motor de reglas como funciones puras en `packages/shared` | Aceptada |
| [0006](decisiones/0006-mapas-svg-json.md) | Mapas como SVG + JSON de datos | Aceptada |
| [0007](decisiones/0007-azar-en-servidor.md) | Dados con PRNG del servidor y semilla secreta | Aceptada |
| [0008](decisiones/0008-persistencia.md) | SQLite al inicio, PostgreSQL al desplegar; Drizzle ORM | Aceptada |
| [0009](decisiones/0009-hosting.md) | Hosting: PC propia + túnel al inicio, nube después | Aceptada |
| [0010](decisiones/0010-identidad-original.md) | Nombre, arte y mapas propios | Aceptada |
| [0011](decisiones/0011-estrategia-pruebas.md) | Vitest para reglas, Playwright de punta a punta | Aceptada |
| [0012](decisiones/0012-presets-reglamentos.md) | Presets basados en los reglamentos 1980 y 2016 | Reemplazada por 0017 |
| [0013](decisiones/0013-misiones-propias.md) | Misiones de diseño propio, parametrizadas por mapa | Aceptada |
| [0014](decisiones/0014-asistencia-total.md) | El sistema automatiza todo lo que no es una decisión | Aceptada |
| [0015](decisiones/0015-camara-cinematica.md) | Cámara con zoom libre y vista cinemática de batalla | Aceptada |
| [0016](decisiones/0016-mapa-mundial-primero.md) | El mapa mundial es el primero; después los regionales | Aceptada |
| [0017](decisiones/0017-solo-reglamento-2016.md) | Solo el reglamento 2016 como base de reglas | Aceptada |
| [0018](decisiones/0018-mapas-generados-desde-natural-earth.md) | Los mapas se generan con código a partir de Natural Earth | Aceptada |
| [0019](decisiones/0019-estilo-tablero-animado.md) | Estilo visual «tablero animado» | Aceptada (revisada por 0022) |
| [0020](decisiones/0020-desarrollo-con-subagentes.md) | Desarrollo con subagentes Sonnet y pruebas exhaustivas | Aceptada |
| [0021](decisiones/0021-mapa-clasico.md) | Segundo mapa mundial «clásico» de 6 continentes | Aceptada (revisada por 0023) |
| [0022](decisiones/0022-estilo-minimalista-y-raster.md) | Estilo minimalista y geometría por partición en raster | Aceptada (revisada por 0024) |
| [0023](decisiones/0023-clasico-con-regiones-tradicionales.md) | El mapa `clasico` usa las regiones tradicionales | Aceptada |
| [0024](decisiones/0024-fronteras-organicas-sin-montanas.md) | Fronteras orgánicas, sin montañas y estrechos con ruta más anchos | Aceptada |
| [0025](decisiones/0025-interfaz-tactil-guiada.md) | Interfaz táctil, guiada y con números | Aceptada |
| [0026](decisiones/0026-mapa-svg-en-fase-1.md) | Mapa como SVG en el navegador durante la Fase 1 | Aceptada |
| [0035](decisiones/0035-modo-reinos-antiguo-y-contado-con-animaciones.md) | «Reinos» con aspecto antiguo, contado con animaciones | Aceptada |
| [0036](decisiones/0036-alojamiento-en-render.md) | Alojamiento en Render con un contenedor | Aceptada |
| [0037](decisiones/0037-europa-completa-mapas-naturales-y-mercenarios.md) | Europa completa, costas naturales, tres mapas más y «Reinos» con coronas y mercenarios | Aceptada |
| [0038](decisiones/0038-musica-por-ambiente-dados-y-colores.md) | Música según cómo vas, dados siempre en su sitio y diez colores nuevos | Aceptada |
| [0039](decisiones/0039-preparacion-creacion-y-ajustes-en-vivo.md) | Orden de preparación, crear partida y ajustes en vivo | Aceptada |
| [0040](decisiones/0040-botones-estadisticas-y-pantalla-final.md) | Botones nuevos, estadísticas en vivo y pantalla final | Aceptada |
| [0041](decisiones/0041-oceanos-relieve-y-torres.md) | Océanos en el agua, relieve y capitales en 3D | Aceptada |
| [0042](decisiones/0042-reloj-en-pausa-y-bono-de-capitales.md) | Reloj en pausa en las batallas y refuerzos por capitales | Aceptada |
| [0043](decisiones/0043-dinamicas-de-mapa.md) | Dinámicas de mapa: arsenal, puerto y fortaleza | Aceptada |
| [0044](decisiones/0044-musica-segun-el-turno.md) | La música sigue a quien tiene el turno | Aceptada |
| [0045](decisiones/0045-terreno-y-bases-con-un-solo-sol.md) | Terreno y bases con un solo sol | Aceptada |
| [0046](decisiones/0046-dinamicas-animadas.md) | Las dinámicas de mapa se ven en el mapa | Aceptada |
| [0047](decisiones/0047-reinos-en-3d.md) | «Reinos» en 3D: relieve, ciudades, tropas, marchas y batalla | Aceptada |
| [0048](decisiones/0048-jugar-sin-dudas.md) | Preparación clara, poderes en el mapa y ver todo lo que pasa | Aceptada |
| [0049](decisiones/0049-lugares-especiales-al-azar.md) | Lugares especiales al azar y tres nuevos | Aceptada |
| [0050](decisiones/0050-presentacion-al-empezar.md) | Presentación al empezar la partida | Aceptada |
| [0051](decisiones/0051-reinos-explicado.md) | «Reinos» se explica mientras se juega | Aceptada |

## Convenciones

- Idioma de la documentación: español. El código (identificadores) va en inglés; los comentarios pueden ir en español.
- Los IDs de spec nunca se reutilizan.
- Fechas en formato ISO (`AAAA-MM-DD`).
