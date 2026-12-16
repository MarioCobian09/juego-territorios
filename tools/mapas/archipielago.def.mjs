// Mapa inventado `archipielago` (SPEC-MAP-007): siete islas y diez zonas; el único para hasta 10 jugadores.
import { crearFicticio } from "./ficticio.mjs";
export const jugadores = 10;
const mapa = crearFicticio({
  id: "archipielago", nombre: "Archipiélago", semilla: 11, reparto: 41, areaMin: 14,
  masas: [
    { id: "norte", manchas: [[-40, 20, 17, 11], [-27, 24, 11, 8]], zonas: [
      { id: "escarcha", nombre: "Escarcha", color: "#6fa8dc", centro: [-48, 20], nombres: ["Hielofirme", "Cumbre Blanca", "Nevada", "Aurora", "Glaciar", "Ventisca", "Témpano"] },
      { id: "pinares", nombre: "Pinares", color: "#4f9a63", centro: [-26, 23], nombres: ["Abetal", "Musgo", "Umbría", "Rocío", "Helechal", "Cedros", "Claro Verde"] } ] },
    { id: "centro", manchas: [[0, 4, 15, 13], [9, -2, 12, 9]], zonas: [
      { id: "corona", nombre: "La Corona", color: "#d8a63a", centro: [-6, 7], nombres: ["Puerta Real", "Dorado", "Torre Alta", "Mercado", "Estandarte", "Cetro", "Vigía", "Plaza Mayor"] },
      { id: "vinas", nombre: "Las Viñas", color: "#a06ab4", centro: [12, -2], nombres: ["Parral", "Lagar", "Bodega", "Racimo", "Vendimia", "Mosto", "Olivar"] } ] },
    { id: "este", manchas: [[42, 18, 16, 12], [50, 9, 10, 9]], zonas: [
      { id: "dunas", nombre: "Dunas", color: "#e08e45", centro: [33, 20], nombres: ["Oasis", "Siroco", "Caravana", "Arenal", "Espejismo", "Duna Roja", "Palmeral"] },
      { id: "jade", nombre: "Jade", color: "#3fa7a3", centro: [52, 12], nombres: ["Bambú", "Pagoda", "Loto", "Grulla", "Templo", "Río Jade", "Farolillo"] } ] },
    { id: "oeste", manchas: [[-44, -12, 12, 12]], zonas: [
      { id: "ceniza", nombre: "Ceniza", color: "#c9674b", centro: [-44, -12], nombres: ["Caldera", "Lava", "Brasa", "Obsidiana", "Humareda", "Fragua", "Carbón", "Cráter"] } ] },
    { id: "sur", manchas: [[-15, -23, 13, 8], [-5, -25, 10, 6]], zonas: [
      { id: "coral", nombre: "Coral", color: "#e27d9b", centro: [-12, -24], nombres: ["Arrecife", "Perla", "Marea", "Caracola", "Bahía Rosa", "Anémona", "Laguna"] } ] },
    { id: "sureste", manchas: [[37, -17, 14, 11]], zonas: [
      { id: "selva", nombre: "Selva", color: "#7fa83a", centro: [37, -17], nombres: ["Jaguar", "Orquídea", "Ceiba", "Tucán", "Lianas", "Cascada", "Manglar", "Colibrí"] } ] },
    { id: "boreal", manchas: [[8, 29, 9, 6]], zonas: [
      { id: "faros", nombre: "Los Faros", color: "#5b84c4", centro: [8, 29], nombres: ["Faro Viejo", "Niebla", "Gaviota", "Ancla"] } ] },
  ],
  rutas: [["norte", "boreal"], ["norte", "centro"], ["norte", "oeste", 2], ["boreal", "centro"], ["boreal", "este"], ["centro", "este"], ["centro", "oeste"], ["centro", "sur"], ["centro", "sureste"], ["este", "sureste", 2], ["oeste", "sur"], ["sur", "sureste"]],
  mares: [{ name: "Mar de Bruma", at: [-20, 8] }, { name: "Mar Dorado", at: [26, 5] }, { name: "Mar del Sur", at: [12, -27] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans, semilla } = mapa;
