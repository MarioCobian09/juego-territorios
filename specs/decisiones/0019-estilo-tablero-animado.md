# ADR-0019: Estilo visual «tablero animado»

| Campo | Valor |
|---|---|
| Estado | Aceptada (revisada por ADR-0022) |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-003 §12, SPEC-UX-001, SPEC-UX-002 |

## Contexto
La primera versión del SVG usaba un estilo de pergamino antiguo. El grupo pidió algo **muy animado, sin formas geométricas y con arte propio, sin copiar**. Como referencia de *ambiente* (no de arte) se citó el tablero de un juego digital de conquista: mar oscuro, costas brillantes, territorios de colores vivos con relieve y fichas con números.

## Decisión
El tablero tiene este estilo, con diseño propio:

| Elemento | Diseño propio |
|---|---|
| Mar | Degradado radial azul petróleo con retícula **hexagonal** tenue; se extiende más allá del lienzo para que la cámara nunca vea un borde |
| Olas | Crestas dibujadas a mano repartidas lejos de la costa; se mecen con desfase |
| Costas | Halo turquesa difuso, borde claro y sombra proyectada hacia abajo a la derecha (la tierra «flota») |
| Territorios | Color plano con **relieve** (luz especular desde arriba a la izquierda) y una **textura de pintura** (manchas y grano) en una capa fija, para que recolorear no cueste |
| Bordes | Contorno oscuro fino entre territorios; más grueso alrededor de cada continente |
| Rutas marítimas | Puntos de luz en curva suave que **fluyen** |
| Ejércitos | **Escudos** del color del jugador con el número; rebotan al cambiar y tiemblan al perder |
| Placas de bono | Píldora oscura con el borde del color del continente y el bono en un círculo |
| Nombres | Ocultos en partida; aparecen en un cartel inferior al pasar el cursor o con «Mostrar nombres» |

**Animaciones de referencia** (en la vista previa; el cliente las rehará con PixiJS y GSAP, SPEC-UX-002):
- entrada del tablero por continentes;
- pulso en los territorios del jugador en turno;
- elevación al pasar el cursor;
- batalla cinemática: la cámara vuela, se dibuja la flecha, ruedan los dados y se muestra la probabilidad, caen las bajas, el escudo viaja y el territorio estalla en una onda al cambiar de color.

**Para no copiar** (ADR-0010):
- no se usan círculos numerados ni la cuadrícula cuadrada del juego de referencia;
- no se usan sus colores de interfaz, sus fuentes ni sus íconos.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Pergamino antiguo (versión 1) | Clásico, legible | Estático; el grupo lo sintió poco animado |
| Minimalista plano | Ligero | Sin personalidad |
| Tablero animado propio (elegida) | Vivo, legible a distancia, muy espectacular en las batallas | Filtros SVG costosos; en el cliente final conviene prerenderizar capas fijas a texturas |

## Consecuencias
- **Positivas:** el estilo queda fijado para el resto de los mapas del catálogo.
- **Negativas:** el cliente con PixiJS debe prerenderizar el mar, las costas y la textura a imágenes (una sola vez) y dejar solo territorios, fichas y efectos como objetos dinámicos.
