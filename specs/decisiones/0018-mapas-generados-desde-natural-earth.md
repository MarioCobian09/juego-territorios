# ADR-0018: Los mapas se generan con código a partir de Natural Earth

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-001, SPEC-MAP-003, SPEC-ARQ-003 |

## Contexto
SPEC-MAP-001 suponía que cada SVG se dibujaba a mano en Inkscape o Figma. El mapa `mundo` usa geografía real (ADR-0016) y una división propia en 45 territorios. Dibujar a mano las costas de 45 territorios es lento, poco preciso y difícil de corregir si cambia la división.

## Decisión
- Los mapas con geografía real se **generan** con `tools/mapas/generar.mjs`:
  - **Datos:** contornos de países de [Natural Earth](https://www.naturalearthdata.com/) (dominio público), tomados del paquete `world-atlas` a escala 1:50 millones.
  - **Definición del mapa:** cada mapa tiene un archivo `<id>.def.mjs`. Allí se arma cada territorio con países completos o recortados con cajas de longitud y latitud, y se definen las anclas de rutas marítimas, etiquetas y placas de bono.
  - **Recorte y unión:** `polygon-clipping`. Los anillos que cruzan el antimeridiano (Rusia, Fiyi) se cortan en 180° antes de recortar.
  - **Proyección:** Natural Earth I (`d3-geo`), usada solo para proyectar puntos. Los `path` se escriben a mano para controlar el orden de los anillos.
  - **Salidas:**
    - `assets/mapas/<id>.svg`: el tablero;
    - `assets/mapas/<id>.datos.json`: nombres, anclas, continentes y conexiones, para la vista previa y luego para `packages/shared`.
- `tools/mapas/servir.mjs` y `tools/mapas/vista/vista-previa.html` dan una vista previa animada en `http://localhost:5180/`.
- Un mapa de fantasía sin geografía real podrá seguir dibujándose a mano, siempre que cumpla las convenciones del SVG de SPEC-MAP-001.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Dibujar a mano en Inkscape | Control artístico total | Muchas horas; las fronteras compartidas no coinciden exactamente; rehacer todo si cambia la división |
| Usar un SVG de mundo ya hecho | Rápido | Licencias dudosas; la división no sería la nuestra |
| Generar desde Natural Earth (elegida) | Costas reales, fronteras idénticas entre vecinos, se regenera en 1 s si cambia la división | Requiere código y ajustes manuales de etiquetas |

## Consecuencias
- **Positivas:**
  - cambiar la división (por ejemplo, unir México) es editar `mundo.def.mjs` y volver a generar;
  - los datos son de dominio público.
- **Negativas:**
  - el SVG pesa unos 900 KB, así que hay que simplificarlo u optimizarlo con SVGO antes de servirlo en el cliente;
  - se descartan islotes de menos de 1.5 px² en la proyección final.
