import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AvisoGuardado } from "../../src/ui/AvisoGuardado";
import type { Sesion } from "../../src/sesion/tipos";

const sesion = (ok: boolean): Sesion => ({
  vista: () => {
    throw new Error("no se usa");
  },
  enviar: () => ({ ok: false, error: "INVALID_ACTION" }),
  suscribir: () => () => {},
  eventos: () => [],
  quienDecide: () => [],
  guardadoOk: () => ok,
});

describe("AvisoGuardado", () => {
  it("avisa de forma visible cuando la partida no se está guardando", () => {
    render(<AvisoGuardado sesion={sesion(false)} />);
    expect(screen.getByRole("status")).toHaveTextContent("La partida no se está guardando");
  });
  it("no muestra nada si se guarda bien", () => {
    render(<AvisoGuardado sesion={sesion(true)} />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
