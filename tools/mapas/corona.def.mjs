// Mapa inventado `corona` (SPEC-MAP-007): tierras en anillo alrededor de un mar, con una isla en el centro.
import { crearFicticio } from "./ficticio.mjs";
export const jugadores = 8;
const mapa = crearFicticio({
  id: "corona", nombre: "El Anillo", semilla: 21, aspereza: 0.07, areaMin: 14, lagosPx: [[810, 475, 60]],
  masas: [
    { id: "anillo", manchas: [[0, 0, 50, 28]], lagos: [[0, 0, 29, 14]], zonas: [
      { id: "alba", nombre: "Alba", color: "#d8a63a", centro: [40, 8], nombres: ["Primera Luz", "Gallo", "Rocalba", "Girasol", "Ámbar", "Umbral", "Miel"] },
      { id: "cenit", nombre: "Cenit", color: "#c9674b", centro: [10, 22], nombres: ["Mediodía", "Solana", "Pico Sol", "Centella", "Arcilla", "Terraza", "Clavel"] },
      { id: "ocaso", nombre: "Ocaso", color: "#a06ab4", centro: [-32, 16], nombres: ["Crepúsculo", "Malva", "Vela", "Penumbra", "Lavanda", "Susurro", "Rubí"] },
      { id: "noche", nombre: "Noche", color: "#5b84c4", centro: [-34, -14], nombres: ["Búho", "Luna Nueva", "Cometa", "Sombra", "Lechuza", "Zafiro", "Eclipse"] },
      { id: "rio", nombre: "Ribera", color: "#4f9a63", centro: [12, -22], nombres: ["Sauce", "Puente Largo", "Remanso", "Nutria", "Trucha", "Cauce", "Ribazo"] } ] },
    { id: "isla", manchas: [[0, 0, 13, 7.5]], zonas: [
      { id: "ojo", nombre: "El Ojo", color: "#3fa7a3", centro: [0, 0], nombres: ["Iris", "Pupila", "Espejo", "Lágrima", "Pestaña"] } ] },
  ],
  rutas: [["isla", "anillo", 4]],
  mares: [{ name: "Mar Interior", at: [0, 10] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans, semilla } = mapa;
