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
- La pantalla de inicio usa `FondoMundo`: las siluetas de los territorios de `mundo.svg` (extraídas por `mapa/siluetas.ts`) en tonos azules sobre un degradado, con deriva lenta, destellos suaves y una franja de luz. Se carga aparte y, si falla, queda el degradado. Con «reducir movimiento» no se anima.
- Esta pantalla usa siempre colores claros sobre fondo azul, también en modo claro del sistema.
- Se añade al roadmap una mini-fase de diseño (pantalla por pantalla) antes de la Fase 3.

## Consecuencias
- En pantallas verticales (móvil) el recorte muestra solo parte del mundo; es decorativo y se acepta.
- Cada pantalla restante se rediseñará con la misma base visual (ver propuesta de Fase 3).
