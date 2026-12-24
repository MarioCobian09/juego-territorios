# ADR-0045: Terreno y bases con un solo sol

Estado: aceptada (2026-12-23). Sustituye el relieve y las torres del ADR-0041.

**Por qué:** al usuario no le gustaron las curvas de nivel (parecían manchas) ni la torre, después el castillo y una primera base (parecían un recorte pegado). Quiere el mapa de siempre, pero que montañas y edificios se vean en 3D y del mismo mundo.

- **Terreno:** `tools/mapas/relieve.mjs` levanta montañas sobre las sierras (`cordilleras.mjs`, o inventadas), las erosiona con lluvia simulada y las ilumina. Sale una imagen translúcida en blanco y negro por mapa, `assets/mapas/relieve/<id>.webp`, recortada a la tierra, que va bajo las fronteras y los números: se ve el color de cada dueño. Los mapas regionales (México, Norteamérica, Europa, Islas Británicas y Japón) llevan sus propias sierras reales, trazadas a mano con más detalle: con las del mapamundi, México entero era una sola franja. Las inventadas son para los tres mapas ficticios.
- **Capital:** una base militar propia (hangar, cuartel y torre de mando) en `mapa/base3d.ts`. Hangar del color de quien la fundó; azotea y torre, de quien la tiene.
- **Un solo sol:** terreno y base comparten la dirección de la luz, y la base proyecta su sombra sobre el suelo. Se dibuja en proyección oblicua, con el suelo de la escena igual al del mapa.
- **Parte del mapa, no del número:** `mapa/bases.ts` la construye en tierra de su territorio, sin tapar números; no se mueve ni cambia de tamaño respecto al mapa al acercarse. Su tamaño es proporcional al del territorio (algo más de un tercio de su ancho), con un tope en los grandes y un mínimo de 15 px en los diminutos para que se distinga: con un tamaño único parecía enorme en los pequeños.
- No hay 3D en marcha: ambas cosas son imágenes ya hechas. Sin WebGL queda una estrella.
- **Descartado:** contornos en bisel, picos sueltos y facetas (se probaron y no gustaron), y un mapa entero en WebGL (obligaría a rehacer toques, cámara y animaciones).
- **Tarjeta de fase:** la tira de los tres pasos va pegada a la tarjeta y opaca, con el botón de avanzar debajo; antes quedaba suelta, dejaba ver el mapa a través y asomaba una marca en la tarjeta.
