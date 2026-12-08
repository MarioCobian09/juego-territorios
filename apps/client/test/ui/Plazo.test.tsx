import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Sesion } from "../../src/sesion/tipos";
import { formatearPlazo, Plazo } from "../../src/ui/partida/Plazo";

afterEach(() => vi.useRealTimers());

describe("formatearPlazo", () => {
  it("minutos y segundos, redondeando hacia arriba", () => {
    expect(formatearPlazo(65_000)).toBe("1:05");
    expect(formatearPlazo(60_000)).toBe("1:00");
    expect(formatearPlazo(59_001)).toBe("1:00");
    expect(formatearPlazo(9_000)).toBe("0:09");
    expect(formatearPlazo(1)).toBe("0:01");
    expect(formatearPlazo(0)).toBe("0:00");
    expect(formatearPlazo(-500)).toBe("0:00");
  });

  it("desde una hora añade las horas", () => {
    expect(formatearPlazo(3_600_000)).toBe("1:00:00");
    expect(formatearPlazo(3 * 3_600_000 - 1000)).toBe("2:59:59");
  });
});

describe("Plazo", () => {
  const sesionCon = (plazo: () => { restante: number } | null): Sesion =>
    ({ suscribir: () => () => {}, plazo }) as unknown as Sesion;

  it("sin plazo (sesión local o partida sin límite) no pinta nada", () => {
    const { container } = render(<Plazo sesion={sesionCon(() => null)} />);
    expect(container.textContent).toBe("");
    const local = render(<Plazo sesion={{ suscribir: () => () => {} } as unknown as Sesion} />);
    expect(local.container.textContent).toBe("");
  });

  it("se repinta cada segundo con lo que diga la sesión (corregido con el reloj del servidor)", () => {
    vi.useFakeTimers();
    let restante = 12_000;
    render(<Plazo sesion={sesionCon(() => ({ restante }))} />);
    expect(screen.getByRole("timer")).toHaveTextContent("Plazo: 0:12");
    expect(screen.getByRole("timer")).not.toHaveClass("urgente");
    restante = 10_000;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("timer")).toHaveTextContent("Plazo: 0:10");
    expect(screen.getByRole("timer")).toHaveClass("urgente");
  });
});
