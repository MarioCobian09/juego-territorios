# Poner Bastión en internet (Render)

Guía para el dueño del juego. Decisión: ADR-0036. Nada de esto lo hace el código solo: la cuenta y el botón de publicar son tuyos.

1. Crea una cuenta en <https://render.com> entrando con GitHub (la misma cuenta donde está el repositorio).
2. En el panel: **New → Blueprint** y elige el repositorio `juego-territorios`.
3. En la rama escribe `diseno/inicio-bastion`. Render lee `render.yaml` y propone un servicio llamado `bastion` en plan gratuito.
4. Pulsa **Apply** y espera a que termine de construirse.
5. Arriba sale la dirección, parecida a `https://bastion-xxxx.onrender.com`. Esa se comparte: no cambia y no hace falta tu computadora encendida.

## Para actualizar
En el servicio, **Manual Deploy → Deploy latest commit**. Hazlo cuando nadie esté jugando: reinicia el servidor.

## Qué esperar del plan gratuito
- Tras 15 minutos sin nadie se duerme; la primera visita tarda cerca de un minuto en despertarlo.
- Al dormirse o reiniciarse se borran las partidas a medias.
- Para que no pase: plan de pago y un disco montado en `/datos`. El juego corre sin permisos de administrador; al montar el disco hay que comprobar que puede escribir en él.

## Comprobado
Con una copia limpia del repositorio, los mismos pasos del `Dockerfile` instalan, compilan y arrancan el juego, que sirve la página, responde a `/__healthcheck` y crea salas. Queda por comprobar: construir la imagen con Docker y el servicio real en Render.
