import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "../src/App";
import { useApp } from "../src/estado/app";

beforeEach(() => {
  localStorage.clear();
  useApp.setState({ pantalla: "inicio", sesion: null, partida: null });
});

describe("esqueleto del cliente", () => {
  it("SPEC-ARQ-005 CA-1: App se renderiza con el título y la pantalla de inicio", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Territorios" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nueva partida" })).toBeInTheDocument();
  });
});
