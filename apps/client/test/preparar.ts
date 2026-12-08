import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { relevo } from "../src/ui/Relevo";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

// Las pruebas con user-event pulsan «Soy …» al instante; la prueba del retardo lo restablece.
relevo.retardoMs = 0;
