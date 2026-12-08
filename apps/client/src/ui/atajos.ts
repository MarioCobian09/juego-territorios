// Atajos de teclado complementarios (SPEC-UX-001 §5.1). Es el único módulo que escucha
// `keydown`. Cada atajo repite un botón visible: la pantalla le da los mismos manejadores que
// usan los botones, y ninguna acción del juego depende de ellos (ADR-0025).

export interface ManejadoresAtajos {
  /** `Intro`: el botón principal del panel de acciones. */
  principal?: () => void;
  /** `Esc`: cancelar, cerrar el panel abierto o quitar la selección. */
  cancelar?: () => void;
  /** `+` / `−` con el foco fuera de un contador: zoom del mapa. */
  acercar?: () => void;
  alejar?: () => void;
  /** `+` / `−` con un contador de ejércitos enfocado (`[data-contador]`): suma o resta 1. */
  sumar?: () => void;
  restar?: () => void;
  /** `Espacio`: vista general del mapa. */
  vistaGeneral?: () => void;
  /** `Z`: deshacer (en el refuerzo). */
  deshacer?: () => void;
}

const TIPOS_SIN_TEXTO = new Set([
  "button",
  "checkbox",
  "radio",
  "range",
  "submit",
  "reset",
  "image",
  "file",
  "color",
]);

/** ¿El foco está en un campo donde se escribe? Ahí los atajos no actúan. */
export function enCampoDeTexto(objetivo: EventTarget | null): boolean {
  if (!(objetivo instanceof HTMLElement)) return false;
  if (objetivo.isContentEditable) return true;
  if (objetivo instanceof HTMLTextAreaElement || objetivo instanceof HTMLSelectElement) return true;
  if (objetivo instanceof HTMLInputElement) return !TIPOS_SIN_TEXTO.has(objetivo.type);
  return false;
}

/**
 * ¿Un control enfocado con el teclado? Ahí `Intro` y `Espacio` ya los resuelve el navegador (pulsan
 * ese botón). Un botón que solo recibió un clic de ratón no cuenta: ahí el atajo sí actúa.
 */
function esControlConTeclado(objetivo: EventTarget | null): boolean {
  if (!(objetivo instanceof Element)) return false;
  if (objetivo.closest("button, a[href], summary, [role='button'], input, select") === null)
    return false;
  try {
    return objetivo.matches(":focus-visible");
  } catch {
    return true; // sin soporte de :focus-visible, se respeta el comportamiento nativo
  }
}

/**
 * Instala el único escuchador de teclado. `obtener` devuelve los manejadores vigentes en cada
 * pulsación (así siempre son los de la última pantalla pintada). Devuelve la función que lo quita.
 */
export function instalarAtajos(
  obtener: () => ManejadoresAtajos,
  destino: Document = document,
): () => void {
  /** `Espacio` que ya resolvió un atajo: su `keyup` no debe pulsar el botón enfocado. */
  let espacioManejado = false;
  const alPulsar = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (enCampoDeTexto(e.target)) return;
    const m = obtener();
    let accion: (() => void) | undefined;
    switch (e.key) {
      case "Enter":
        // Con un botón enfocado, `Intro` ya lo pulsa el navegador: no se repite.
        if (e.repeat || esControlConTeclado(e.target)) return;
        accion = m.principal;
        break;
      case "Escape":
        accion = m.cancelar;
        break;
      case "+":
      case "-":
      case "−": {
        const contador =
          e.target instanceof Element && e.target.closest("[data-contador]") !== null;
        const mas = e.key === "+";
        accion = contador ? (mas ? m.sumar : m.restar) : mas ? m.acercar : m.alejar;
        break;
      }
      case " ":
        if (esControlConTeclado(e.target)) return;
        accion = m.vistaGeneral;
        espacioManejado = accion !== undefined;
        break;
      case "z":
      case "Z":
        accion = m.deshacer;
        break;
      default:
        return;
    }
    if (!accion) return;
    e.preventDefault();
    accion();
  };
  // Un botón pulsa con `Espacio` al soltar la tecla: si el atajo ya actuó, se cancela ese segundo efecto.
  const alSoltar = (e: KeyboardEvent) => {
    if (e.key === " " && espacioManejado) {
      espacioManejado = false;
      e.preventDefault();
    }
  };
  destino.addEventListener("keydown", alPulsar);
  destino.addEventListener("keyup", alSoltar);
  return () => {
    destino.removeEventListener("keydown", alPulsar);
    destino.removeEventListener("keyup", alSoltar);
  };
}
