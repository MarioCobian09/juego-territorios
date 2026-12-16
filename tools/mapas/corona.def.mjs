// Mapa inventado `corona` (SPEC-MAP-007): tierras en anillo alrededor de un mar, con una isla en el centro.
import { crearFicticio } from "./ficticio.mjs";
export const jugadores = 8;
const mapa = crearFicticio({
  id: "corona", nombre: "El Anillo", semilla: 21, reparto: 27, aspereza: 0.75, frontera: 1.2, forma: 0.42, areaMin: 10, lagosPx: [[810, 475, 60], [258, 591, 40]],
  masas: [
    { id: "anillo", vuelta: -22, manchas: [[-24, 8, 29, 19], [22, 12, 29, 15], [24, -11, 27, 17], [-14, -14, 32, 14]], lagos: [[-9, 1, 20, 13], [13, -1, 18, 13]], zonas: [
      { id: "alba", nombre: "Alba", color: "#d8a63a", centro: [40, 8], nombres: ["Primera Luz", "Gallo", "Rocalba", "Girasol", "Ámbar", "Umbral", "Miel"] },
      { id: "cenit", nombre: "Cenit", color: "#c9674b", centro: [4, 17], nombres: ["Mediodía", "Solana", "Pico Sol", "Centella", "Arcilla", "Terraza", "Clavel"] },
      { id: "ocaso", nombre: "Ocaso", color: "#a06ab4", centro: [-30, 17], nombres: ["Crepúsculo", "Malva", "Vela", "Penumbra", "Lavanda", "Susurro", "Rubí"] },
      { id: "noche", nombre: "Noche", color: "#5b84c4", centro: [-34, -14], nombres: ["Búho", "Luna Nueva", "Cometa", "Sombra", "Lechuza", "Zafiro", "Eclipse"] },
      { id: "rio", nombre: "Ribera", color: "#4f9a63", centro: [12, -22], nombres: ["Sauce", "Puente Largo", "Remanso", "Nutria", "Trucha", "Cauce", "Ribazo"] } ] },
    { id: "isla", manchas: [[-4, 1, 10, 7], [6, -1, 9, 6]], zonas: [
      { id: "ojo", nombre: "El Ojo", color: "#3fa7a3", centro: [0, 0], nombres: ["Iris", "Pupila", "Espejo", "Lágrima", "Pestaña"] } ] },
  ],
  rutas: [["isla", "anillo", 4]],
  mares: [{ name: "Mar Interior", at: [0, 10] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans, semilla } = mapa;
