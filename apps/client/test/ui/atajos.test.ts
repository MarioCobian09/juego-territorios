import { afterEach, describe, expect, it, vi } from "vitest";
import { enCampoDeTexto, instalarAtajos } from "../../src/ui/atajos";

let quitar: (() => void) | null = null;
afterEach(() => {
  quitar?.();
  quitar = null;
  document.body.replaceChildren();
});

function tecla(objetivo: Element, tipo: "keydown" | "keyup", key: string): KeyboardEvent {
  const e = new KeyboardEvent(tipo, { key, bubbles: true, cancelable: true });
  objetivo.dispatchEvent(e);
  return e;
}

describe("atajos de teclado (SPEC-UX-001 §5.1)", () => {
  it("Intro con un botón enfocado con el teclado lo deja al navegador (sin doble acción)", () => {
    const principal = vi.fn();
    quitar = instalarAtajos(() => ({ principal }));
    const b = document.createElement("button");
    document.body.appendChild(b);
    b.focus();
    // jsdom no entiende :focus-visible: se trata como foco de teclado.
    const e = tecla(b, "keydown", "Enter");
    expect(principal).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });

  it("Intro con un botón enfocado solo por clic de ratón actúa una vez y cancela el clic nativo", () => {
    const principal = vi.fn();
    quitar = instalarAtajos(() => ({ principal }));
    const b = document.createElement("button");
    b.matches = (() => false) as unknown as typeof b.matches; // sin :focus-visible
    document.body.appendChild(b);
    const e = tecla(b, "keydown", "Enter");
    expect(principal).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
  });

  it("Espacio que resolvió un atajo cancela también el keyup (no pulsa el botón enfocado)", () => {
    const vistaGeneral = vi.fn();
    quitar = instalarAtajos(() => ({ vistaGeneral }));
    const b = document.createElement("button");
    b.matches = (() => false) as unknown as typeof b.matches;
    document.body.appendChild(b);
    expect(tecla(b, "keydown", " ").defaultPrevented).toBe(true);
    expect(tecla(b, "keyup", " ").defaultPrevented).toBe(true);
    expect(vistaGeneral).toHaveBeenCalledTimes(1);
    expect(tecla(b, "keyup", " ").defaultPrevented).toBe(false); // solo una vez
  });

  it("Espacio sobre un botón enfocado con teclado no se toca (ni keydown ni keyup)", () => {
    const vistaGeneral = vi.fn();
    quitar = instalarAtajos(() => ({ vistaGeneral }));
    const b = document.createElement("button");
    document.body.appendChild(b);
    b.focus();
    expect(tecla(b, "keydown", " ").defaultPrevented).toBe(false);
    expect(tecla(b, "keyup", " ").defaultPrevented).toBe(false);
    expect(vistaGeneral).not.toHaveBeenCalled();
  });

  it("con un campo de texto enfocado no actúa ninguna tecla", () => {
    const m = {
      principal: vi.fn(),
      cancelar: vi.fn(),
      acercar: vi.fn(),
      alejar: vi.fn(),
      vistaGeneral: vi.fn(),
      deshacer: vi.fn(),
    };
    quitar = instalarAtajos(() => m);
    const i = document.createElement("input");
    i.type = "text";
    document.body.appendChild(i);
    expect(enCampoDeTexto(i)).toBe(true);
    for (const k of ["Enter", "Escape", "+", "-", " ", "z"]) tecla(i, "keydown", k);
    for (const f of Object.values(m)) expect(f).not.toHaveBeenCalled();
  });
});
