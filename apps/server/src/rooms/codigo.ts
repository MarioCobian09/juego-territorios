// Código de sala (D5): 6 caracteres de un alfabeto sin símbolos ambiguos (sin 0, 1, I, L, O).
import { randomInt } from "node:crypto";

export const ALFABETO_CODIGO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const LONGITUD_CODIGO = 6;

const FORMATO = new RegExp(`^[${ALFABETO_CODIGO}]{${LONGITUD_CODIGO}}$`);

/** ¿Tiene `x` la forma de un código de sala (6 símbolos del alfabeto)? */
export function esCodigoValido(x: unknown): x is string {
  return typeof x === "string" && FORMATO.test(x);
}

/**
 * Genera un código con `crypto.randomInt` que `existe` no reconozca. Lanza si, tras muchos
 * intentos, no encuentra uno libre (espacio saturado).
 */
export function generarCodigo(existe: (codigo: string) => boolean): string {
  for (let intento = 0; intento < 1000; intento++) {
    let codigo = "";
    for (let i = 0; i < LONGITUD_CODIGO; i++) {
      codigo += ALFABETO_CODIGO.charAt(randomInt(ALFABETO_CODIGO.length));
    }
    if (!existe(codigo)) return codigo;
  }
  throw new Error("generarCodigo: no queda ningún código libre");
}
