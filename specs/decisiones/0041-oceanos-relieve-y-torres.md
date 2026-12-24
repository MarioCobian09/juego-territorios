# ADR-0041: Océanos en el agua, relieve y capitales en 3D

Estado: aceptada (2026-12-20). El relieve y las torres los sustituye el [ADR-0045](0045-terreno-y-bases-con-un-solo-sol.md).

- `tools/mapas/decorar.mjs` recoloca los nombres de los océanos donde caben enteros sobre el agua y añade el relieve; `generar.mjs` lo llama al final. Una prueba falla si un nombre pisa tierra.
- Relieve: curvas de nivel y sombra suave, vectores en blanco y negro translúcido recortados a los territorios, bajo fronteras y números. En los mapas reales siguen sierras verdaderas (`cordilleras.mjs`); en los inventados, lomas propias. Sin glifos de montaña (ADR-0024) y por debajo de 350 KB por mapa.
- El usuario pidió terminar sin esperar la muestra en un solo mapa; si no gusta, se quita borrando el grupo `relieve`.
- Capital: un bastión propio modelado con Three.js, dibujado una vez por pareja de colores como imagen. Base del color de quien la fundó y bandera de quien la tiene; sube al revelarse y tiembla al ser capturada. Sin WebGL queda la estrella.
