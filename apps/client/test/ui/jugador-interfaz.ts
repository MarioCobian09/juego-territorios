// «Jugador de interfaz» para las pruebas: lee solo la interfaz renderizada (el paso del panel de
// acciones, los botones por su nombre y los territorios resaltados) y la maneja con clics.
import { act, screen } from "@testing-library/react";
import type userEvent from "@testing-library/user-event";
import { useApp } from "../../src/estado/app";

export type Usuario = ReturnType<typeof userEvent.setup>;

export const boton = (nombre: string | RegExp) => screen.getByRole("button", { name: nombre });
export const hayBoton = (nombre: string | RegExp) => screen.queryByRole("button", { name: nombre });
export const resaltados = (como: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(`[data-res="${como}"]`));
/** Paso que muestra el panel de acciones (`data-paso`), o null si no hay panel (relevo, etc.). */
export const pasoEnPantalla = (): string | null =>
  document.querySelector(".panel-acciones")?.getAttribute("data-paso") ?? null;

export interface OpcionesJugador {
  /** Ataques que intenta en cada turno antes de terminarlo. */
  ataquesPorTurno: number;
  /** Intenta mover tropas una vez por turno. */
  mover?: boolean;
  /** Registro de lo que hizo (para comprobar que usó la interfaz). */
  traza?: string[];
}

/** Estado del jugador entre pasos (turno actual y ataques que le quedan). */
export interface EstadoJugador {
  turno: string;
  ataques: number;
  /** Ya movió tropas este turno. */
  movio: boolean;
}

export function nuevoEstadoJugador(): EstadoJugador {
  return { turno: "", ataques: 0, movio: false };
}

const esperar = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

/**
 * Hace UNA cosa con la interfaz. Devuelve false cuando ya no hay nada más que hacer (resultados).
 * Todo el flujo del turno: relevo, preparación, canje, refuerzo, ataque, conquista, defensa,
 * mover tropas y fin de turno.
 */
export async function jugarUnPaso(
  user: Usuario,
  est: EstadoJugador,
  op: OpcionesJugador,
): Promise<boolean> {
  if (useApp.getState().pantalla === "resultados") return false;
  const nota = (s: string) => op.traza?.push(s);
  const soy = hayBoton(/^Soy /);
  if (soy) {
    await user.click(soy);
    return true;
  }
  const entendido = hayBoton("Entendido");
  if (entendido) {
    await user.click(entendido);
    return true;
  }
  const paso = pasoEnPantalla();
  const [primero] = resaltados("elegible");
  switch (paso) {
    case "reclamar":
      await user.click(primero as HTMLElement);
      await user.click(boton(/^Reclamar /));
      break;
    case "elegir-cuartel":
      await user.click(primero as HTMLElement);
      await user.click(boton("Elegir cuartel"));
      break;
    case "colocar-inicial":
      await user.click(primero as HTMLElement);
      await user.click(boton("Todos aquí"));
      await user.click(boton("Confirmar"));
      break;
    case "inicio-turno":
      est.ataques = op.ataquesPorTurno;
      est.movio = false;
      {
        // Tras el cálculo el turno arranca solo; si no, se pulsa «Empezar».
        const empezar = hayBoton("Empezar");
        if (empezar) await user.click(empezar);
      }
      break;
    case "canje": {
      const ahoraNo = hayBoton("Ahora no");
      await user.click(ahoraNo ?? boton("Canjear"));
      nota(ahoraNo ? "canje-no" : "canje");
      break;
    }
    case "refuerzo":
      await user.click(primero as HTMLElement);
      await user.click(boton("Todos aquí"));
      await user.click(boton(/^Confirmar/));
      break;
    case "ataque-menu": {
      const atacar = hayBoton("Atacar");
      if (atacar && !atacar.hasAttribute("disabled") && est.ataques > 0) {
        est.ataques--;
        await user.click(atacar);
      } else if (op.mover && !est.movio && hayBoton("Mover tropas")) {
        est.movio = true;
        await user.click(boton("Mover tropas"));
      } else {
        await user.click(boton("Terminar turno"));
        nota("terminar");
      }
      break;
    }
    case "ataque-origen":
      if (resaltados("elegible").length > 0 && est.ataques >= 0) {
        await user.click(primero as HTMLElement);
      } else await user.click(boton("Cancelar"));
      break;
    case "ataque-destino": {
      const [destino] = resaltados("objetivo");
      await user.click(destino as HTMLElement);
      break;
    }
    case "ataque-opciones": {
      const auto = hayBoton("Hasta ganar");
      if (auto) {
        await user.click(auto);
        nota("hasta-ganar");
      } else {
        await user.click(boton("Tirar una vez"));
        nota("tirar");
      }
      // Si no se conquistó, el objetivo sigue: se deja para el siguiente ataque.
      if (pasoEnPantalla() === "ataque-opciones") await user.click(boton("Cancelar"));
      break;
    }
    case "conquista":
      await user.click(boton("Mover"));
      nota("conquista");
      break;
    case "defensa":
      await user.click(hayBoton("2 dados") ?? boton("1 dado"));
      nota("defensa");
      break;
    case "mover-pregunta":
      await user.click(boton("Terminar turno"));
      nota("terminar");
      break;
    case "mover-origen":
      await user.click(primero as HTMLElement);
      break;
    case "mover-destino": {
      const [destino] = resaltados("objetivo");
      await user.click(destino as HTMLElement);
      break;
    }
    case "mover-cantidad":
      await user.click(boton("Mover"));
      nota("mover");
      break;
    default:
      await esperar();
  }
  return true;
}

/** Juega hasta que pase a Resultados (o se agoten los pasos). Devuelve cuántos pasos dio. */
export async function jugarHastaElFin(
  user: Usuario,
  op: OpcionesJugador,
  maxPasos = 4000,
): Promise<number> {
  const est = nuevoEstadoJugador();
  for (let i = 0; i < maxPasos; i++) {
    if (!(await jugarUnPaso(user, est, op))) return i;
  }
  throw new Error("la partida no terminó con la interfaz");
}
