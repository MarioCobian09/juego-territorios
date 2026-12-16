import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach } from "vitest";
import { olvidarCache, saltarTutorial } from "../src/ui/tutorial/memoria";
import { relevo } from "../src/ui/Relevo";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

// Las pruebas con user-event pulsan «Soy …» al instante; la prueba del retardo lo restablece.
relevo.retardoMs = 0;

// El tutorial tiene sus propias pruebas: en las demás, quien juega ya sabe.
beforeEach(() => {
  olvidarCache();
  if (typeof localStorage !== "undefined") saltarTutorial();
});
