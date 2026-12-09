# Pendientes que deja la Fase 1

Lo que quedó fuera de la Fase 1 (cliente con juego local), con la fase en la que conviene resolverlo. Se guarda aquí porque el registro de trabajo de los subagentes no se versiona.

## Para la Fase 2 (multijugador)
> **Resueltos en la Tarea 8 de la Fase 2** (`test/ui/PartidaSesionFalsa.test.tsx`, `test/ui/resumen.test.ts`, `test/ui/PartidaEnLinea.test.tsx`): CA-7 con una `Sesion` falsa (Tarea 7), registro con `attacker`/`defender` («Ana atacó a Beto: 6 – 2», también en el registro local), «Robaste una carta» solo al dueño de la mano y «Beto robó una carta» a los demás en el registro (sin duplicados al reconectar), colocaciones sin confirmar descartadas con el aviso al recargar (D11). `?auto=1` no aplica en línea (la ayuda se desactiva con `DatosPartida.local`).
- **SPEC-ARQ-005 CA-7:** probar la pantalla de partida con una `Sesion` de mentira (solo `Resultados` se prueba así). Es lo que garantiza que `SesionRemota` entra sin tocar la interfaz.
- **Registro:** `BATTLE_RESOLVED` no trae el jugador, así que el registro no dice quién atacó. Pedir `attacker`/`defender` en el evento (SPEC-ARQ-002) y mostrarlo.
- **Colocaciones sin confirmar:** no se guardan; al recargar se descartan con aviso. En multijugador conviene decidir si el servidor las conserva.
- **«Robaste una carta»:** con un humano y bots se ve mientras juegan los bots; revisar el aviso cuando haya varios jugadores remotos.
- El botón `?auto=1` es solo del cliente local; en multijugador no aplica.

## Para la Fase 3 (pulido)
- **Probabilidad por destino resaltado:** hoy solo se muestra la del objetivo ya elegido; mostrar la probabilidad sobre cada destino resaltado (SPEC-UX-003 §4).
- **Ruido de formato:** Prettier se aplicó a `apps/client/src` y `test` en la Tarea 7 y a `e2e` en la 8; añadir `prettier --check` al flujo para que no vuelvan los diffs ruidosos.
- Con zoom 2× en celular los nombres de territorios vecinos se rozan; revisar con la vista cinemática y el diseño final de insignias.
- Prueba de usabilidad real (SPEC-UX-003 CA-1: un jugador nuevo completa su turno sin leer reglas).
- La prueba de punta a punta usa bots sin pausa (`?auto=1`); con las animaciones de la Fase 3 habrá que ajustarla.
- **Revancha en línea:** mensaje `rematch` del servidor para avisar a todos los de la sala terminada (hoy solo el anfitrión ve el enlace nuevo y debe pasarlo al grupo; el texto de Resultados lo dice con honestidad).
- **Diferidos de la revisión de la Tarea 8:** (M4) en el lobby el cerrojo de envíos se suelta con cualquier `events`, así que un doble toque puede colarse y el servidor responde con error; (M6) tras reconectar se pierde el aviso de una carta ganada durante la caída, porque el `sync` no la trae; (M8) «Salir» de la partida no pide confirmación, y en línea cuesta más. Retomarlos en la Fase 3 con el resto del pulido.

## Para decidir tras jugar con gente
- **Balance de misiones** ([`calibracion.md`](../mapas/calibracion.md)): las misiones de dos continentes ganan poco (0,53–0,66 del equilibrio) y «ocupar» y «eliminar» ganan de más (1,4–1,6). Con bots que no persiguen su misión las cifras son solo indicativas.
- Balance general de `mundo` y `clasico` (bonos, ejércitos iniciales, duración de las partidas): ajustar con partidas reales, no con simulaciones.
- Ritmo de los bots (600 ms por jugada) y si hace falta un botón de «saltar» en el registro de sus pasos.
