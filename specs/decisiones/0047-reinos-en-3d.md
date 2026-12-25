# ADR-0047: «Reinos» en 3D

Estado: aceptada (2026-12-24). Cambia el aspecto del modo (ADR-0035 y ADR-0037) y lo que duran algunas animaciones; las reglas no cambian.

**Por qué:** el usuario pidió llevar al modo de Europa el 3D y el relieve de los demás mapas y mejorarlos. Reinos seguía siendo un dibujo plano a tinta. Se conserva el pergamino: lo que cambia es que encima hay cosas de verdad, con el mismo sol y el mismo contorno que las bases (ADR-0045).

## En el mapa
- **Relieve a tinta:** el terreno de `europa` con luces y sombras sepia (`europa-tinta.webp`, lo genera `tools/mapas/relieve.mjs`), sin curvas ni picos sueltos.
- **Ciudades:** cada una de las 15 es una maqueta propia con su monumento (Coliseo, cúpulas doradas de Kiev, Partenón…), cerca de donde está la ciudad de verdad. Con castillo, la rodea una muralla. Los tejados llevan el color de quien la tiene. Su corona y su nombre van al pie.
- **Tropas:** miniaturas 3D (soldado, arquero, jinete y catapulta) en lugar de siluetas; el número sigue diciendo cuántas son.
- **Bosques:** robles, abetos y palmeras según la zona. Se apartan de la tropa, de las ciudades y del agua (`mapa/arboles.ts`).
- **Mar:** naves y serpientes también son maquetas.
- Todo esto se modela una vez y se guarda como imagen: el mapa no gasta más por ser 3D.

## Lo que se mueve
En el lienzo 3D que ya tenía el mapa (`teatro.ts`), con `mapa/tres/actosReinos.ts`:
- **Marchas:** la tropa va a saltos, como piezas de tablero, y levanta polvo. Rodea las bahías, pasa de vecino en vecino y, si hay mar, embarca y sigue la ruta dibujada. Mientras camina, ya no está en su origen.
- **Asalto:** la catapulta avanza, dispara y las piedras vuelan en arco; solo derriban las que acertaron.
- **Castillo nuevo:** la muralla sale del suelo por partes.
- Duran algo más si hay más que ver: por mar, lejos, o un castillo. Lo dice `duracionSuceso`, así que bots y plazos también esperan.

## La batalla
Las dos huestes entran marchando en un prado, con la ciudad o el castillo que se disputa al fondo (`ui/reinos/campo3d.ts`). Cada tirada se ve: piedras, flechas, carga de caballería o choque general, y caen los que tocan. Los dados, las cuentas y las bajas siguen encima, en la página.
- La formación es un cálculo aparte (`formacion.ts`): infantería delante, arqueros detrás, catapultas al fondo y caballería en el flanco lejano, para que nadie tape a nadie. Se dibujan 17 figuras por bando como mucho; el número dice la verdad.
- Cada tipo de figura se funde en dos mallas repetidas. Medido: 119 imágenes por segundo en ordenador y 111 con el procesador frenado cuatro veces.
- El lienzo se comparte entre batallas y se prepara a los 5 segundos de empezar, para que la primera no dé un tirón.

## Si el equipo no puede
Sin 3D, con movimiento reducido o si resulta lento, quedan los dibujos planos de antes. Nada de lo que hace falta para jugar está solo en el 3D.

**Descartado:** mapa inclinado con cámara libre (se lee peor en un teléfono y rompe los toques) y modelos descargados (peso y licencias, ADR-0010).
