# ADR-0029 — Partida a pantalla completa con HUD flotante

- Estado: aceptada (rama `diseno/inicio-bastion`)
- Contexto: la pantalla de Partida tenía marcos, barra superior, navegación y panel lateral; el mapa quedaba pequeño y la pantalla recargada.

## Decisión
1. El mapa ocupa toda la pantalla; todo lo demás flota encima (HUD).
2. Arriba a la izquierda, pestaña con color, nombre, turno y cartas del **jugador actual** (se tomó la posición de las referencias; invertirla es cambiar `.hud-superior`). Tocarla abre «Mis cartas».
3. Arriba al centro, solo 3 fases: Refuerzo / Ataque / Mover (se quita «Fin»). «Ahora/Después» queda solo para lectores de pantalla.
4. Botones redondos a la derecha (Jugadores, Mis cartas, Misión, Nombres, Salir) con `aria-label`; los paneles se abren como hoja flotante.
5. Los nombres de territorio solo se ven con el botón «Nombres» (ya no dependen del zoom). Bordes de territorios y continentes en negro.
6. Abajo, tarjeta del color del jugador: territorio bajo el cursor o elegido y ejércitos por colocar; el número corre al cambiar (`useContadorAnimado`, respeta «reducir movimiento»).
7. Al empezar turno, el cálculo de refuerzos aparece partida a partida (territorios, continentes, canje) y el total pasa a la tarjeta.
8. Refuerzo: `RuedaAjuste` (arrastrar a los lados suma/resta, más rápido cuanto más lejos). Es atajo táctil; «Menos/Más» siguen siendo el control accesible (ADR-0025: nada de teclado fuera de `atajos.ts`).

## Consecuencias
Pruebas de BarraFase ajustadas a 3 pasos; la lógica de flujo no cambia.
