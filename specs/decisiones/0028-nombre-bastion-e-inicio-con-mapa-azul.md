# ADR-0028: Nombre «Bastión» y pantalla de inicio con mapa azul animado

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-08 |
| Specs afectadas | SPEC-UX-001 (pantalla Inicio) |
| Relacionada | ADR-0010 (identidad original), ADR-0022 (estilo) |

## Contexto
El juego usaba un nombre provisional («Territorios»). El usuario quiere un nombre propio inspirado en el género pero sin tocar derechos de ninguna marca, y una pantalla de inicio con el mapa del mundo de fondo, en azul y con movimiento leve (referencia de composición: logo arriba, botones grandes apilados al centro). El diseño se hace pantalla por pantalla, antes de la noche de prueba con amigos.

## Decisión
- Nombre del juego: **Bastión**. Es una palabra común en español; antes de publicar a más gente hay que comprobar que no esté registrada para juegos (no se ha verificado).
- Solo cambia el nombre visible (título, pantalla de inicio, texto de compartir). Los paquetes internos (`@territorios/*`) y la carpeta del repositorio **no** se renombran: no los ve nadie y renombrar añade riesgo sin valor.
- Fondo `FondoMundo` en todas las pantallas salvo la partida: siluetas de `mundo.svg` (`mapa/siluetas.ts`) en azul, con poco aumento (×1,6). Cada 14 s, y al cambiar de pantalla, la zona visible se desvanece y aparece otra (Europa, Asia, Norteamérica, África, Sudamérica, Oceanía). Solo se animan opacidad y transformaciones (baratas); sin filtros ni desenfoques. Se carga aparte; si falla queda el degradado. Con «reducir movimiento» no se anima.
- Logo único (SVG: placa azul con borde dorado y almenas), igual en pantallas grandes y chicas. Grande y centrado en el inicio; al entrar a una opción sube y se achica un poco (transición CSS), siempre centrado.
- Cabecera común con botón de salida grande (arriba a la derecha) en todas las pantallas menos el inicio.
- Inicio con dos botones, «Partida local» y «Partida en línea» (más «Continuar partida» si hay guardada). «Partida local» abre Preparar; «Partida en línea» abre una pantalla propia (apodo, crear sala, unirse con código) con menú a la izquierda y panel a la derecha en pantallas anchas, al estilo de un menú de consola.
- Las pantallas con fondo usan colores claros sobre azul, también en modo claro del sistema, y paneles de vidrio oscuro. Entradas de pantalla y botones con animaciones breves.
- Antes de este cambio se probó una cámara con mucho zoom y viaje entre zonas; se descartó por exagerada.
- Esta pantalla usa siempre colores claros sobre fondo azul, también en modo claro del sistema.
- Se añade al roadmap una mini-fase de diseño (pantalla por pantalla) antes de la Fase 3.

## Consecuencias
- Cada pantalla restante se rediseñará con la misma base visual (ver propuesta de Fase 3).
