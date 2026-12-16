# ADR-0037: Europa completa, costas naturales, tres mapas más y «Reinos» con coronas y mercenarios

Estado: aceptada (2026-12-16). Sustituye de ADR-0034 la forma de dibujar los mapas inventados y de ADR-0035 las guarniciones quietas.

## Mapas
- `europa` pasa de 39 a 49 territorios: gana Gales, el norte de África, Prusia, las tierras de Rus y más divisiones en el centro. Sirve igual para el modo normal y para «Reinos».
- Nuevos: `japon` (50), `norteamerica` (52) y `britanicas` (57) (SPEC-MAP-008). Costas de Natural Earth y divisiones propias: las imágenes que aportó el usuario son referencia de reparto, no se copia su arte ni se guardan en el repo.
- Estos mapas se «siembran» (`tools/mapas/siembra.mjs`): un punto por territorio y el programa reparte la tierra, con fronteras quebradas. Donde un brazo de mar es más fino de lo que se puede dibujar se rellena (`mas`) o se abre (`sin`) a mano.
- Los inventados ya no son óvalos: la costa es la línea de nivel de un relieve con ruido, con bahías, penínsulas, islotes y lagos; los territorios quedan desiguales, como en un mapa real. Conservan id, nombres y zonas.

## Animaciones
- Al conquistar ya no viaja ningún círculo: el territorio se pinta desde el lado del ataque y su número sube. En «Reinos» marchan las figuras de los soldados.
- El tutorial espera a que la cámara se detenga antes de oscurecer y resaltar.

## Reinos
- Cada ciudad enseña en el mapa su corona (dorada las mayores, negra las demás) con el tributo que paga.
- Las tropas se ven como figuras, una por tipo de unidad, con su cantidad: un solo número no decía qué había dentro.
- Los mercenarios de 2 y 3 jugadores juegan de verdad: cada ronda se puja por mandarlos (SPEC-REG-004 §3.10).
- Sigue automático, para no parar la partida de los demás: las bajas (primero las más baratas), el orden de las batallas y la repetición de dados del castillo.

## Lo que se acepta
- Las partidas guardadas de mapas que han cambiado no se pueden continuar: el servidor y el navegador las descartan al cargar.
