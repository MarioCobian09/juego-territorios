# ADR-0032: mapa de México, ventana de bonos y reparto inicial

Estado: aceptada (2026-12-15)

## Mapa de México (`mexico`)
- 32 estados en 6 regiones con bono (Noroeste 5, Noreste 3, Occidente 4, Centro 6, Sur 3, Península 2). La etiqueta de zona es «Región».
- Las fronteras interiores son **rectas dibujadas a mano** entre vértices compartidos (`tools/mapas/mexico.def.mjs`); cada estado es un anillo recortado con el contorno real de México (Natural Earth). Estilo minimalista: sin curvas (`estilo.chaikin: false`, `estilo.suavidad: 0` → `data-suavidad="0"` en el SVG), costa simplificada (`pesoMinimo`) y fronteras con pocos tramos (`tolFrontera`).
- Los estados chicos del centro (CDMX, Morelos, Tlaxcala, Aguascalientes, Colima) se agrandan por licencia de tablero para que quepan sus insignias.
- Ruta marítima: Baja California Sur–Sinaloa. Misiones y bonos en `packages/shared/maps/fuentes/mexico.juego.json`.

## Bonos
- Salen de «Jugadores» y tienen su propia ventana (botón 🏅 «Bonos por zona»): cada zona con su bono, quién la tiene y sus territorios.
- Las placas «+N» del mapa se ven hasta zoom 2,5× (antes solo con la vista general).

## Reparto inicial
- Partida local: se puede elegir «Territorios» (al azar / cada quien elige) y «Ejércitos iniciales» (solos / por turnos / en secreto) sin cambiar de reglamento.
- Reparto automático (y bots y tiempo agotado en la preparación): proporcional, con más ejércitos en las fronteras amenazadas (peso 1 a 2,5). Antes todo caía en el territorio más amenazado (17 en uno y 1 en los demás).
- Tabla de ejércitos (2→40, 3→35, 4→30, 5→25, 6→25) = SPEC-REG-001 §3.3 y reglamento 2016 del repositorio.
- Colocación en secreto: el mapa suma lo ya enviado (`retirables`) al conteo público; antes volvía a 1 y la rueda podía dejar números negativos.

## Otros
- Cambio de jugador en la preparación: la franja central del cambio de turno, con rótulo propio, en vez de abrir la ventana de jugadores.
- Océanos sobre la tierra; el parpadeo del cálculo de ejércitos solo aclara el color.
- Inicio: «Volver a la sala XXXXXX» para cada asiento guardado (el servidor reconoce el token).
- Guía de primera vez en el inicio (6 pasos, se guarda en `localStorage` «territorios:guia-vista»; reabrible con «Cómo se juega»).
- Mundo: frontera Norte Andino / Andes Centrales en línea recta (el norte de Perú, hasta 4,7° S, pasa al Norte Andino; antes había un gancho en la costa) y Moldavia pasa a «Italia y Balcanes» para limpiar el saliente en Ucrania.
